import "server-only";
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { and, desc, eq, gt, gte, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { galleryLoginCodes } from "@/lib/db/schema";

/**
 * Gallery sign-in (brief 09): the parent's email + a 6-digit code we email them. No passwords. Only hashes are saved:
 * the email as SHA-256 (to find their galleries), the code as an HMAC with GALLERY_SESSION_SECRET (a stolen database
 * can't be used to guess codes). A code works for 10 minutes and 5 tries; after the 5th wrong try no new code is sent
 * for 10 minutes. The session is a signed, httpOnly cookie (30 days) holding the email hash only.
 */
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;
const SESSION_DAYS = 30;
const COOKIE = "th_gallery";

const secret = () => process.env.GALLERY_SESSION_SECRET ?? "";
export const galleryAuthReady = () => secret().length >= 32;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
/** The same hash the database computes from bookings.email (lib/gallery/family.ts). */
export const emailHashOf = (email: string) => createHash("sha256").update(normalizeEmail(email), "utf8").digest("hex");
const codeHash = (emailHash: string, code: string) => createHmac("sha256", secret()).update(`code:${emailHash}:${code}`).digest("hex");
const sign = (value: string) => createHmac("sha256", secret()).update(`gallery-session:v1:${value}`).digest("base64url");

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A new code for this email (the older ones stop working). Null when no code should go out right now. */
export async function newCode(emailHash: string, now = new Date()): Promise<string | null> {
  const db = getDb();
  const since = new Date(now.getTime() - CODE_MINUTES * 60_000);
  // locked: 5 wrong tries on a recent code
  const [locked] = await db.select({ id: galleryLoginCodes.id }).from(galleryLoginCodes).where(and(eq(galleryLoginCodes.emailHash, emailHash), gte(galleryLoginCodes.attempts, CODE_TRIES), gt(galleryLoginCodes.createdAt, since))).limit(1);
  if (locked) return null;
  // at most 5 codes an hour for one email
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(galleryLoginCodes)
    .where(and(eq(galleryLoginCodes.emailHash, emailHash), gt(galleryLoginCodes.createdAt, new Date(now.getTime() - 3_600_000))));
  if (n >= 5) return null;
  await db.update(galleryLoginCodes).set({ usedAt: now }).where(and(eq(galleryLoginCodes.emailHash, emailHash), isNull(galleryLoginCodes.usedAt)));
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(galleryLoginCodes).values({ emailHash, codeHash: codeHash(emailHash, code), expiresAt: new Date(now.getTime() + CODE_MINUTES * 60_000), createdAt: now });
  return code;
}

export type CodeCheck = { ok: true } | { ok: false; reason: "expired" | "locked" } | { ok: false; reason: "wrong"; left: number };

/** Checks a typed code (one try). Right: the code is used up. */
export async function checkCode(emailHash: string, code: string, now = new Date()): Promise<CodeCheck> {
  const db = getDb();
  const [row] = await db.select().from(galleryLoginCodes).where(and(eq(galleryLoginCodes.emailHash, emailHash), isNull(galleryLoginCodes.usedAt))).orderBy(desc(galleryLoginCodes.createdAt)).limit(1);
  if (!row || row.expiresAt <= now) return { ok: false, reason: "expired" };
  if (row.attempts >= CODE_TRIES) return { ok: false, reason: "locked" };
  if (/^\d{6}$/.test(code) && same(row.codeHash, codeHash(emailHash, code))) {
    await db.update(galleryLoginCodes).set({ usedAt: now }).where(eq(galleryLoginCodes.id, row.id));
    return { ok: true };
  }
  const attempts = row.attempts + 1;
  await db.update(galleryLoginCodes).set({ attempts }).where(eq(galleryLoginCodes.id, row.id));
  return attempts >= CODE_TRIES ? { ok: false, reason: "locked" } : { ok: false, reason: "wrong", left: CODE_TRIES - attempts };
}

/** The session cookie's value: "<email hash>.<expires, seconds>.<signature>". */
export function sessionValue(emailHash: string, now = Date.now()): string {
  const body = `${emailHash}.${Math.floor(now / 1000) + SESSION_DAYS * 86_400}`;
  return `${body}.${sign(body)}`;
}

/** The email hash in a valid, unexpired session value (null otherwise). */
export function readSession(value: string | undefined, now = Date.now()): string | null {
  const [hash, exp, sig] = (value ?? "").split(".");
  if (!hash || !exp || !sig || !galleryAuthReady()) return null;
  if (!/^[0-9a-f]{64}$/.test(hash) || Number(exp) * 1000 <= now) return null;
  return same(sig, sign(`${hash}.${exp}`)) ? hash : null;
}

/** The signed-in family's email hash (route handlers). */
export async function sessionEmailHash(): Promise<string | null> {
  return readSession((await cookies()).get(COOKIE)?.value);
}

export function startSession(res: NextResponse, emailHash: string): void {
  res.cookies.set(COOKIE, sessionValue(emailHash), { httpOnly: true, sameSite: "lax", secure: Boolean(process.env.VERCEL), path: "/", maxAge: SESSION_DAYS * 86_400 });
}

export function endSession(res: NextResponse): void {
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: Boolean(process.env.VERCEL), path: "/", maxAge: 0 });
}
