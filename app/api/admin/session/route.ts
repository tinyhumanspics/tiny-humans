import { NextResponse } from "next/server";
import { isAuthConfigured, signedIn } from "@/lib/admin/auth";
import { isStorageConfigured } from "@/lib/settings/server";

export const dynamic = "force-dynamic";

/** Who is signed in to /admin: `person` is someone the owner added (null = the owner). */
export async function GET() {
  const who = await signedIn();
  return NextResponse.json(
    {
      authenticated: who !== null,
      person: who?.person ? { name: who.person.name, email: who.person.email } : null,
      authConfigured: isAuthConfigured(),
      storageConfigured: isStorageConfigured(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
