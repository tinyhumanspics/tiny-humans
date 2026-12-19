import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerOnly } from "@/lib/admin/owner-only";
import { isDatabaseConfigured } from "@/lib/db/client";
import { log } from "@/lib/log";
import { listWebsiteReviews, setReviewShown, setReviewTop } from "@/lib/reviews/server";
import { readJson, TOO_LARGE, tooLargeResponse } from "@/lib/security/body";

export const dynamic = "force-dynamic";
const NO_STORE = { "cache-control": "no-store" };

const reference = z.string().trim().min(3).max(40);
const body = z.union([z.object({ reference, approved: z.boolean() }), z.object({ reference, locale: z.enum(["en", "es"]), on: z.boolean() })]);

/** Owner only: /admin → Settings, "Reviews on the website" (owner, Dec 19). `ready` false = no database. */
export async function GET() {
  const denied = await ownerOnly();
  if (denied) return denied;
  if (!isDatabaseConfigured()) return NextResponse.json({ ready: false, reviews: [] }, { headers: NO_STORE });
  try {
    return NextResponse.json({ ready: true, reviews: await listWebsiteReviews() }, { headers: NO_STORE });
  } catch (err) {
    log.error("admin.reviews", "List failed", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load the reviews. Please try again." }, { status: 500, headers: NO_STORE });
  }
}

/**
 * Owner only: put a review on the website or take it off (`approved`), or put it at the top of the English or the Spanish
 * pages (`locale`, `on`). Answers with the new list.
 */
export async function POST(req: Request) {
  const denied = await ownerOnly();
  if (denied) return denied;
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503, headers: NO_STORE });
  const raw = await readJson(req, 4_000);
  if (raw === TOO_LARGE) return tooLargeResponse();
  const parsed = body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the details." }, { status: 400, headers: NO_STORE });
  try {
    const change = parsed.data;
    const saved = "approved" in change ? await setReviewShown(change.reference, change.approved) : await setReviewTop(change.reference, change.locale, change.on);
    if (!saved) return NextResponse.json({ error: "This review can't go on the website (the family didn't say OK)." }, { status: 400, headers: NO_STORE });
    return NextResponse.json({ ready: true, reviews: await listWebsiteReviews() }, { headers: NO_STORE });
  } catch (err) {
    log.error("admin.reviews", "Top review not saved", { error: err as Error });
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
