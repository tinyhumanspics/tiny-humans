import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { GalleryInputError } from "@/lib/gallery/server";
import { makeTestFamily, testFamily } from "@/lib/gallery/test-family";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const input = z.object({
  firstName: z.string().trim().min(1, "Type your first name.").max(60),
  email: z.string().trim().email("Type your email.").max(200),
  babyName: z.string().trim().max(60),
  bundleId: z.string().trim().min(1, "Pick a bundle.").max(100),
  locale: z.enum(["en", "es"]),
});

async function guard() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503 });
  return null;
}

const failed = (err: unknown) => {
  if (err instanceof GalleryInputError) return NextResponse.json({ error: err.message }, { status: 400 });
  if (isMissingTable(err)) return NextResponse.json({ error: "The gallery tables aren't there yet: they're added by the next deploy." }, { status: 503 });
  log.error("admin.client-gallery", "Test family failed", { error: err as Error });
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

/** Owner only: /admin → Settings, "Try it with a test family" (owner, Dec 4): the one there is now. */
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    return NextResponse.json({ family: await testFamily() });
  } catch (err) {
    return failed(err);
  }
}

/** Owner only: makes the test family (his own email; no money, calendar or Meta). */
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please try again." }, { status: 400 });
  try {
    return NextResponse.json({ family: await makeTestFamily(parsed.data) });
  } catch (err) {
    return failed(err);
  }
}
