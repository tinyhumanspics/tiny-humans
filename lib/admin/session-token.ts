import { createHmac, timingSafeEqual } from "crypto";

/**
 * The /admin session cookie value: "<expiry ms>.<epoch>.<HMAC>" for the owner, "<expiry ms>.<epoch>.<person id>.<HMAC>"
 * for someone the owner added (owner, Dec 18). The epoch is the owner's current session epoch
 * (lib/admin/session-epoch.ts): raising it signs out every other device, theirs too. Cookies from before epochs existed
 * ("<expiry>.<HMAC>") read as epoch 0, so nobody is signed out by the upgrade itself.
 */
const sign = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("base64url");

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

const PERSON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `person`: the id of someone the owner added; leave it out for the owner. */
export function createSessionToken(secret: string, epoch: number, maxAgeSec: number, now = Date.now(), person?: string): string {
  if (person !== undefined && !PERSON.test(person)) throw new Error("bad person id");
  const payload = `${now + maxAgeSec * 1000}.${Math.max(0, Math.trunc(epoch))}${person ? `.${person}` : ""}`;
  return `${payload}.${sign(secret, payload)}`;
}

/** The session's epoch, expiry (ms) and person (null = the owner) when the cookie is genuine and unexpired, else null. */
export function readSessionToken(token: string | undefined, secret: string, now = Date.now()): { epoch: number; expiresAt: number; person: string | null } | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length === 2) {
    const [exp, sig] = parts;
    return /^\d+$/.test(exp) && Number(exp) >= now && safeEqual(sig, sign(secret, exp)) ? { epoch: 0, expiresAt: Number(exp), person: null } : null;
  }
  if (parts.length === 3 || parts.length === 4) {
    const [exp, epoch] = parts;
    const person = parts.length === 4 ? parts[2] : null;
    const sig = parts[parts.length - 1];
    if (!/^\d+$/.test(exp) || !/^\d+$/.test(epoch) || Number(exp) < now || (person !== null && !PERSON.test(person))) return null;
    return safeEqual(sig, sign(secret, parts.slice(0, -1).join("."))) ? { epoch: Number(epoch), expiresAt: Number(exp), person } : null;
  }
  return null;
}
