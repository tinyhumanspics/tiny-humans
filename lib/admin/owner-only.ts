import "server-only";
import { NextResponse } from "next/server";
import { signedIn } from "./auth";

/**
 * For the owner's own routes (People, Face ID / Touch ID, "Sign out all other devices"): a response when the caller
 * isn't the owner (signed out: 401; someone he added: 403), null when it's him.
 */
export async function ownerOnly(): Promise<NextResponse | null> {
  const who = await signedIn();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401, headers: { "cache-control": "no-store" } });
  if (who.person) return NextResponse.json({ error: "Only the owner can change this." }, { status: 403, headers: { "cache-control": "no-store" } });
  return null;
}
