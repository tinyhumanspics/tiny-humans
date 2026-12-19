import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "crypto";

/**
 * Passwords of the people the owner adds to /admin (owner, Dec 18), kept only as a scrypt hash:
 * "scrypt$<N>$<r>$<p>$<salt>$<hash>" (base64url). OWASP's minimum for scrypt: N = 2^17, r = 8, p = 1 (128 MB, a few
 * hundred ms once per sign-in). The parameters travel with the hash, so they can be raised later without a reset.
 */
const N = 2 ** 17;
const R = 8;
const P = 1;
const KEY = 32;

import { PASSWORD_MAX, PASSWORD_MIN } from "./password-rules";

const scrypt = (password: string, salt: Buffer, keylen: number, o: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, o, (err, key) => (err ? reject(err) : resolve(key))));
const options = (n: number, r: number, p: number): ScryptOptions => ({ N: n, r, p, maxmem: 256 * n * r + 16 * 1024 * 1024 });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, KEY, options(N, R, P));
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash || ![n, r, p].every((x) => /^\d+$/.test(x))) return false;
  const want = Buffer.from(hash, "base64url");
  if (want.length < 16) return false;
  const key = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64url"), want.length, options(Number(n), Number(r), Number(p)));
  return timingSafeEqual(key, want);
}

/** What a new password must be, in the owner area's words (null = fine). */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `At least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `${PASSWORD_MAX} characters at most.`;
  return null;
}
