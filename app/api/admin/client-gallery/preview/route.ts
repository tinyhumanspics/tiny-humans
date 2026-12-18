import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { ownerPreview } from "@/lib/gallery/family";
import { getLeadRow } from "@/lib/leads/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store", "x-robots-tag": "noindex" };

/** Owner only: "See what they see" (owner, Dec 17), the family's gallery page as they get it, from their card. */
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "signed_out" }, { status: 401, headers: NO_STORE });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  const ref = z.string().trim().min(3).max(40).safeParse(new URL(req.url).searchParams.get("b"));
  if (!ref.success) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  try {
    const row = await getLeadRow(ref.data);
    const preview = row ? await ownerPreview(row) : null;
    if (!row || !preview) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ ...preview, parentName: row.parentName.split(" ")[0] }, { headers: NO_STORE });
  } catch (err) {
    log.error("admin.gallery-preview", "Preview failed", { error: err as Error, reference: ref.data });
    return NextResponse.json({ error: "generic" }, { status: 500, headers: NO_STORE });
  }
}
