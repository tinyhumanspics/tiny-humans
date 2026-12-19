/**
 * SERVER ONLY. Owner login: the password (ADMIN_PASSWORD) or a passkey (lib/admin/passkeys.ts); the people he adds
 * (owner, Dec 18) sign in with their own email and password (lib/admin/people.ts). Then a signed, httpOnly session
 * cookie (ADMIN_SESSION_SECRET) that carries the owner's session epoch, so "Sign out all other devices" can end every
 * other session without changing the secret (which also signs the families' payment links).
 * isAdmin: anyone signed in. isOwner: the owner only (People and his own sign-in settings).
 */
import { timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./cookie";
import { activePerson } from "./people";
import { currentSessionEpoch } from "./session-epoch";
import { createSessionToken, readSessionToken } from "./session-token";

export { SESSION_COOKIE };
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function secret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 16 ? s : null;
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && secret());
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function checkPassword(input: string): boolean {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || !secret()) return false;
  return safeEqual(input, pw);
}

/**
 * A session cookie value at the owner's current epoch. `signedInAt` keeps an existing session's sign-in time (when
 * a cookie is only re-issued), so re-issuing never makes a session look freshly signed in.
 */
export async function newSessionToken(signedInAt = Date.now(), person?: string): Promise<string> {
  return createSessionToken(secret()!, await currentSessionEpoch(), SESSION_MAX_AGE, signedInAt, person);
}

/** Cookie attributes for setting (maxAge = SESSION_MAX_AGE) or clearing (maxAge = 0) the session. */
export function sessionCookieOptions(maxAge = SESSION_MAX_AGE) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge, priority: "high" as const };
}

type Person = { id: string; name: string; email: string };

/**
 * The live session (null when signed out, expired or signed out from another device). `person` is someone the owner
 * added (null = the owner); they lose it the moment he removes them.
 */
async function currentSession(): Promise<{ signedInAt: number; person: Person | null } | null> {
  const s = secret();
  if (!s) return null;
  const session = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value, s);
  if (!session || session.epoch !== (await currentSessionEpoch())) return null;
  const signedInAt = session.expiresAt - SESSION_MAX_AGE * 1000;
  if (!session.person) return { signedInAt, person: null };
  try {
    const person = await activePerson(session.person, signedInAt);
    return person ? { signedInAt, person } : null;
  } catch {
    return null;
  }
}

/** Anyone signed in: the owner or someone he added. */
export async function isAdmin(): Promise<boolean> {
  return (await currentSession()) !== null;
}

/** The owner only: People, Face ID / Touch ID and "Sign out all other devices". */
export async function isOwner(): Promise<boolean> {
  const session = await currentSession();
  return session !== null && session.person === null;
}

/** Who is signed in, for the owner area: null = nobody; `person` null = the owner. */
export async function signedIn(): Promise<{ person: Person | null } | null> {
  const session = await currentSession();
  return session && { person: session.person };
}

/** When the owner's current session signed in (null when not signed in, or signed in as someone he added). */
export async function sessionSignedInAt(): Promise<number | null> {
  const session = await currentSession();
  return session && !session.person ? session.signedInAt : null;
}

/** How recently the owner must have signed in to add a sign-in device (OWASP: re-authenticate for new credentials). */
export const RECENT_SIGN_IN_MS = 15 * 60_000;

/** The owner, signed in within RECENT_SIGN_IN_MS, so a borrowed or stolen session can't quietly add its own passkey. */
export async function signedInRecently(now = Date.now()): Promise<boolean> {
  const session = await currentSession();
  return session !== null && session.person === null && now - session.signedInAt <= RECENT_SIGN_IN_MS;
}
