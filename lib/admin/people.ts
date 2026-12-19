import "server-only";
import { createHash, randomBytes } from "crypto";
import { asc, eq, sql } from "drizzle-orm";
import { site } from "@/config/site";
import { getDb, isDatabaseConfigured, isUndefinedTable } from "@/lib/db/client";
import { adminPeople, type AdminPerson } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "./password";

/**
 * People the owner lets into /admin (owner, Dec 18: "my brother's gonna have access… I can add his email and he can log
 * in"). The owner adds a name and an email; they get a link (emailed, and the owner can copy it to text it) where they
 * choose their own password. Then they sign in with that email and password. They see everything in /admin except
 * People and the owner's sign-in settings (Face ID, "Sign out all other devices"), which stay the owner's.
 */
export const INVITE_DAYS = 7;
const INVITE_MS = INVITE_DAYS * 24 * 60 * 60_000;

export interface PersonSummary {
  id: string;
  name: string;
  email: string;
  /** "invited" until they choose a password. */
  state: "invited" | "active";
  /** When their link stops working (null once it's used). */
  linkExpiresAt: string | null;
  lastSignInAt: string | null;
  createdAt: string;
}

export class PeopleError extends Error {}

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");
export const joinUrl = (token: string) => `${site.url.replace(/\/$/, "")}/admin/join/${token}`;
const normalEmail = (email: string) => email.trim().toLowerCase();

/** Migration 0072 applied (false shows "needs a one-time database update" instead of People). */
export async function peopleReady(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  try {
    await getDb().select({ id: adminPeople.id }).from(adminPeople).limit(1);
    return true;
  } catch (err) {
    if (isUndefinedTable(err)) return false;
    throw err;
  }
}

const summary = (p: AdminPerson): PersonSummary => ({
  id: p.id,
  name: p.name,
  email: p.email,
  state: p.passwordHash ? "active" : "invited",
  linkExpiresAt: p.inviteHash && p.inviteExpiresAt ? p.inviteExpiresAt.toISOString() : null,
  lastSignInAt: p.lastSignInAt?.toISOString() ?? null,
  createdAt: p.createdAt.toISOString(),
});

export async function listPeople(): Promise<PersonSummary[]> {
  return (await getDb().select().from(adminPeople).orderBy(asc(adminPeople.createdAt))).map(summary);
}

const newInvite = (now: Date) => {
  const token = randomBytes(32).toString("base64url");
  return { token, inviteHash: sha256(token), inviteExpiresAt: new Date(now.getTime() + INVITE_MS) };
};

/** Adds someone; returns them and their link (the only time the link exists outside their email). */
export async function addPerson(name: string, email: string, now = new Date()): Promise<{ person: PersonSummary; token: string }> {
  const db = getDb();
  const [taken] = await db.select({ id: adminPeople.id }).from(adminPeople).where(sql`lower(${adminPeople.email}) = ${normalEmail(email)}`).limit(1);
  if (taken) throw new PeopleError("They're already on the list. Use Send a new link instead.");
  const { token, ...invite } = newInvite(now);
  const [row] = await db.insert(adminPeople).values({ name: name.trim(), email: normalEmail(email), ...invite, createdAt: now }).returning();
  return { person: summary(row), token };
}

/** "Send a new link": the old one stops working. Their password (if they have one) works until they choose a new one. */
export async function newLink(id: string, now = new Date()): Promise<{ person: PersonSummary; token: string }> {
  const { token, ...invite } = newInvite(now);
  const [row] = await getDb().update(adminPeople).set(invite).where(eq(adminPeople.id, id)).returning();
  if (!row) throw new PeopleError("They're not on the list any more.");
  return { person: summary(row), token };
}

/** Removes someone: they're signed out on their next tap. */
export async function removePerson(id: string): Promise<void> {
  await getDb().delete(adminPeople).where(eq(adminPeople.id, id));
}

/**
 * Their link: sets their password, uses up the link and ends their older sessions. Null when the link is wrong,
 * used or expired.
 */
export async function setPasswordFromLink(token: string, password: string, now = new Date()): Promise<{ id: string; signedInAt: number } | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const db = getDb();
  const [row] = await db.select().from(adminPeople).where(eq(adminPeople.inviteHash, sha256(token))).limit(1);
  if (!row || !row.inviteExpiresAt || row.inviteExpiresAt.getTime() < now.getTime()) return null;
  const passwordHash = await hashPassword(password);
  // the link works once, even with two taps at the same time
  const [done] = await db
    .update(adminPeople)
    .set({ passwordHash, inviteHash: null, inviteExpiresAt: null, sessionsFrom: now, lastSignInAt: now })
    .where(eq(adminPeople.inviteHash, sha256(token)))
    .returning({ id: adminPeople.id });
  return done ? { id: done.id, signedInAt: now.getTime() } : null;
}

/** Their email and password; null when either is wrong (or they haven't chosen a password yet). */
export async function checkPersonPassword(email: string, password: string, now = new Date()): Promise<{ id: string } | null> {
  if (!isDatabaseConfigured() || !email.trim()) return null;
  let row: AdminPerson | undefined;
  try {
    [row] = await getDb().select().from(adminPeople).where(sql`lower(${adminPeople.email}) = ${normalEmail(email)}`).limit(1);
  } catch (err) {
    if (isUndefinedTable(err)) return null;
    throw err;
  }
  if (!row?.passwordHash || !(await verifyPassword(password, row.passwordHash))) return null;
  await getDb().update(adminPeople).set({ lastSignInAt: now }).where(eq(adminPeople.id, row.id));
  return { id: row.id };
}

/** Who a session belongs to, while they're still on the list and the session is newer than their password. */
export async function activePerson(id: string, signedInAt: number): Promise<{ id: string; name: string; email: string } | null> {
  if (!isDatabaseConfigured()) return null;
  const [row] = await getDb().select().from(adminPeople).where(eq(adminPeople.id, id)).limit(1);
  if (!row?.passwordHash) return null;
  if (row.sessionsFrom && signedInAt < row.sessionsFrom.getTime() - 1000) return null;
  return { id: row.id, name: row.name, email: row.email };
}
