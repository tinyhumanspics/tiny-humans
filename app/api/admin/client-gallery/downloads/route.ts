import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { driveProblem } from "@/lib/gallery/drive";
import { GalleryInputError, pickDownloads } from "@/lib/gallery/server";
import { getLeadRow } from "@/lib/leads/server";
import { log } from "@/lib/log";
import { readJson, TOO_LARGE, tooLargeResponse } from "@/lib/security/body";

export const dynamic = "force-dynamic";
const NO_STORE = { "cache-control": "no-store" };

const schema = z.object({ reference: z.string().trim().min(3).max(40), itemIds: z.array(z.string().trim().min(1).max(200)).min(1).max(20) });

/**
 * Owner area → a family's card → 2 · Their picks → "Download their picks" (owner, Dec 18): download addresses for up
 * to 20 of the picks they sent at a time (they last about an hour, so the page asks right before it uses them).
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401, headers: NO_STORE });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503, headers: NO_STORE });
  const raw = await readJson(req, 8192);
  if (raw === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Something's missing. Please try again." }, { status: 400, headers: NO_STORE });
  try {
    const row = await getLeadRow(parsed.data.reference);
    if (!row) return NextResponse.json({ error: "Lead not found." }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ files: await pickDownloads(row, parsed.data.itemIds) }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof GalleryInputError) return NextResponse.json({ error: err.message }, { status: 400, headers: NO_STORE });
    log.error("admin.client-gallery", "Pick downloads failed", { error: err as Error });
    return NextResponse.json({ error: driveProblem(err) }, { status: 502, headers: NO_STORE });
  }
}
