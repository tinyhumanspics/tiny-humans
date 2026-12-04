import { NextResponse } from "next/server";
import { appLocale } from "@/i18n/config";
import { thumbnailBytes } from "@/lib/gallery/drive";
import { familyPhoto } from "@/lib/gallery/family";
import { failed, guard } from "@/lib/gallery/http";
import { plain, watermark } from "@/lib/gallery/watermark";
import { getSiteSettings } from "@/lib/settings/server";

export const dynamic = "force-dynamic";

/**
 * A sneak peek photo for the signed-in family: OneDrive's resized copy ("web" for the wall, "view" for full screen)
 * with the live season's watermark printed in. The browser never gets a OneDrive link. Private cache only.
 */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { hash, res } = await guard(req, "galleryPhoto");
  if (res) return res;
  const q = new URL(req.url).searchParams;
  try {
    const itemId = (await params).itemId;
    const { watermark: wm } = await familyPhoto(hash!, q.get("g") ?? "", itemId);
    const bytes = await thumbnailBytes(itemId, q.get("size") === "view" ? "c1600x1600" : "large");
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const out = wm ? await watermark(bytes, themeId, appLocale(q.get("l"))) : await plain(bytes);
    return new NextResponse(new Uint8Array(out), {
      headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600", "x-robots-tag": "noindex", "content-disposition": "inline" },
    });
  } catch (err) {
    return failed(err, "gallery.photo");
  }
}
