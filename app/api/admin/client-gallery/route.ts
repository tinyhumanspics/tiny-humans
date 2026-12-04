import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { driveProblem } from "@/lib/gallery/drive";
import { GalleryInputError, clientGalleryView, linkClientFolder, makeClientFoldersNow } from "@/lib/gallery/server";
import { getLeadRow } from "@/lib/leads/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const reference = z.string().trim().min(3).max(40);
const action = z.discriminatedUnion("action", [
  z.object({ reference, action: z.literal("make") }),
  z.object({ reference, action: z.literal("link"), folderId: z.string().trim().min(1).max(200) }),
]);

async function guard() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503 });
  return null;
}

const failed = (err: unknown) => {
  if (err instanceof GalleryInputError) return NextResponse.json({ error: err.message }, { status: 400 });
  if (isMissingTable(err)) return NextResponse.json({ error: "The gallery tables aren't there yet: they're added by the next deploy." }, { status: 503 });
  log.error("admin.client-gallery", "Client gallery action failed", { error: err as Error });
  return NextResponse.json({ error: driveProblem(err) }, { status: 502 });
};

/** Owner only: a family's OneDrive folder and the sneak peek photo count (their card in /admin → Leads). */
export async function GET(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const ref = reference.safeParse(new URL(req.url).searchParams.get("reference"));
  if (!ref.success) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  try {
    const row = await getLeadRow(ref.data);
    if (!row) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    return NextResponse.json({ view: await clientGalleryView(row) });
  } catch (err) {
    return failed(err);
  }
}

/** Owner only: "Make it now" (make the folders) or "Change folder" (use an existing Clients/* folder). */
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please try again." }, { status: 400 });
  try {
    const row = await getLeadRow(parsed.data.reference);
    if (!row) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    if (parsed.data.action === "make") await makeClientFoldersNow(row);
    else await linkClientFolder(row, parsed.data.folderId);
    return NextResponse.json({ view: await clientGalleryView(row) });
  } catch (err) {
    return failed(err);
  }
}
