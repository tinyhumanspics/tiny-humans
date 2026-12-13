import { NextResponse } from "next/server";
import { familyVideo, linkVideo } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";

export const dynamic = "force-dynamic";

/**
 * The finished video (owner, Dec 12) for the signed-in family, or, with ?t=, for the family link: sends the player to
 * OneDrive's short-lived address, so the video streams straight from OneDrive (it lets a player skip ahead).
 */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const q = new URL(req.url).searchParams;
  const token = q.get("t");
  const { hash, res } = await guard(req, "galleryPhoto", !token);
  if (res) return res;
  try {
    const itemId = (await params).itemId;
    const url = token ? await linkVideo(token, itemId) : await familyVideo(hash!, q.get("g") ?? "", itemId);
    return NextResponse.redirect(url, { status: 302, headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.video");
  }
}
