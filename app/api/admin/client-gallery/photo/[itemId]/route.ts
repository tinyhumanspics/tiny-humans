import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { rawPhotoBytes, thumbnailBytes } from "@/lib/gallery/drive";
import { plain } from "@/lib/gallery/watermark";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Owner only: a small picture of one of a family's photos (their picks on the card), straight from OneDrive; RAW picks show the camera's own JPEG. */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const raw = new URL(req.url).searchParams.get("raw") === "1";
    const bytes = await plain(await (raw ? rawPhotoBytes : thumbnailBytes)((await params).itemId, "medium"));
    return new NextResponse(new Uint8Array(bytes), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
  } catch (err) {
    log.error("admin.client-gallery", "Thumbnail failed", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load the picture." }, { status: 502 });
  }
}
