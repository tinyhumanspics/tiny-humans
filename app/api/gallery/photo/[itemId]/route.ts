import { NextResponse } from "next/server";
import { appLocale } from "@/i18n/config";
import { thumbnailBytes } from "@/lib/gallery/drive";
import { familyPhoto, linkPhoto } from "@/lib/gallery/family";
import { failed, guard } from "@/lib/gallery/http";
import { plain, watermark } from "@/lib/gallery/watermark";
import { getSiteSettings } from "@/lib/settings/server";

export const dynamic = "force-dynamic";

/**
 * A photo for the signed-in family (or, with ?t=, for the family link): OneDrive's resized copy ("web" for the wall,
 * "view" for full screen). Sneak peek photos get the live season's watermark printed in (logo + "SNEAK PEEK");
 * finished photos get the logo alone while the balance isn't paid (?w=1 on the page's URLs then).
 * The browser never gets a OneDrive link here. Private cache only.
 */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const q = new URL(req.url).searchParams;
  const token = q.get("t");
  const { hash, res } = await guard(req, "galleryPhoto", !token);
  if (res) return res;
  try {
    const itemId = (await params).itemId;
    const asked = q.get("w") === "1";
    const mark = token ? { ...(await linkPhoto(token, itemId, asked)), final: true } : await familyPhoto(hash!, q.get("g") ?? "", itemId, asked);
    const bytes = await thumbnailBytes(itemId, q.get("size") === "view" ? "c1600x1600" : "large");
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const out = mark.watermark ? await watermark(bytes, themeId, appLocale(q.get("l")), !mark.final) : await plain(bytes);
    return new NextResponse(new Uint8Array(out), {
      headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600", "x-robots-tag": "noindex", "content-disposition": "inline" },
    });
  } catch (err) {
    return failed(err, "gallery.photo");
  }
}
