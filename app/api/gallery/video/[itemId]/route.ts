import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { familyVideo, linkVideo, ownerVideo } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";

export const dynamic = "force-dynamic";

/**
 * The finished video (owner, Dec 12) for the signed-in family, or, with ?t=, for the family link: sends the player to
 * OneDrive's short-lived address, so the video streams straight from OneDrive (it lets a player skip ahead). With ?o=1,
 * for the owner's "See what they see".
 */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const q = new URL(req.url).searchParams;
  const token = q.get("t");
  const owner = !token && q.get("o") === "1" && (await isAdmin());
  const { hash, res } = await guard(req, "galleryPhoto", !token && !owner);
  if (res) return res;
  try {
    const itemId = (await params).itemId;
    const url = token ? await linkVideo(token, itemId) : owner ? await ownerVideo(q.get("g") ?? "", itemId) : await familyVideo(hash!, q.get("g") ?? "", itemId);
    return NextResponse.redirect(url, { status: 302, headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.video");
  }
}
