import { createHash, createHmac } from "node:crypto";

/**
 * The family link (/g/<token>, brief 09): the token is signed from the gallery and its link number, so "Make a new
 * link" (number + 1) stops the old one. Only the token's hash is stored. Pure: unit tested.
 */
export function linkToken(secret: string, galleryId: string, version: number): string {
  if (!secret) throw new Error("GALLERY_SESSION_SECRET is not set");
  return createHmac("sha256", secret).update(`family-link:v1:${galleryId}:${version}`).digest("base64url").slice(0, 32);
}

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Anything else in /g/… is not a link we made (no database lookup). */
export const looksLikeToken = (token: string) => /^[A-Za-z0-9_-]{32}$/.test(token);
