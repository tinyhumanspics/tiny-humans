import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { rawPhotoBytes, thumbnailBytes } from "@/lib/gallery/drive";
import { plain } from "@/lib/gallery/watermark";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/** Owner only: one of a family's photos, straight from OneDrive: small (their picks), or with `big` full screen (owner, Dec 27). RAW picks show the camera's own JPEG. */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const q = new URL(req.url).searchParams;
    const bytes = await plain(await (q.get("raw") === "1" ? rawPhotoBytes : thumbnailBytes)((await params).itemId, q.get("big") === "1" ? "c1600x1600" : "medium"));
    return new NextResponse(new Uint8Array(bytes), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
  } catch (err) {
    log.error("admin.client-gallery", "Thumbnail failed", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load the picture." }, { status: 502 });
  }
}
