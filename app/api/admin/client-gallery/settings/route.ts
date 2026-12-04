import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { galleryEnabled, setGalleryEnabled } from "@/lib/gallery/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Owner only: the "Client gallery" switch (/admin → Settings). */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ enabled: await galleryEnabled(), databaseConfigured: isDatabaseConfigured() });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503 });
  const parsed = z.object({ enabled: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose on or off." }, { status: 400 });
  try {
    return NextResponse.json({ enabled: await setGalleryEnabled(parsed.data.enabled), databaseConfigured: true });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ error: "The gallery tables aren't there yet: they're added by the next deploy." }, { status: 503 });
    log.error("admin.client-gallery", "Couldn't change the switch", { error: err as Error });
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  }
}
