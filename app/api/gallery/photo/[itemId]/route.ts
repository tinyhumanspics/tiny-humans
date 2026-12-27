import { NextResponse } from "next/server";
import { appLocale } from "@/i18n/config";
import { rawPhotoBytes, thumbnailBytes } from "@/lib/gallery/drive";
import { isAdmin } from "@/lib/admin/auth";
import { familyPhoto, linkPhoto, ownerPhoto } from "@/lib/gallery/family";
import { failed, guard } from "@/lib/gallery/http";
import { plain, watermark } from "@/lib/gallery/watermark";

export const dynamic = "force-dynamic";

/**
 * A photo for the signed-in family (or, with ?t=, for the family link): OneDrive's resized copy ("web" for the wall,
 * "view" for full screen), or the camera's own JPEG when it's a RAW file. Sneak peek photos get the white watermark printed in (sun, cloud, "Tiny Humans" and
 * "SNEAK PEEK"), and full screen waits for their balance when they're asked to pay first; finished photos get it without the words while the balance isn't paid (?w=1 on the page's URLs then).
 * With ?o=1, for the owner's "See what they see" (signed in to /admin). The browser never gets a OneDrive link here.
 * Private cache only.
 */
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const q = new URL(req.url).searchParams;
  const token = q.get("t");
  const owner = !token && q.get("o") === "1" && (await isAdmin());
  const { hash, res } = await guard(req, "galleryPhoto", !token && !owner);
  if (res) return res;
  try {
    const itemId = (await params).itemId;
    const asked = q.get("w") === "1";
    const big = q.get("size") === "view";
    const mark = token
      ? { ...(await linkPhoto(token, itemId, asked)), final: true, raw: false }
      : owner
        ? await ownerPhoto(q.get("g") ?? "", itemId, asked)
        : await familyPhoto(hash!, q.get("g") ?? "", itemId, asked, big);
    const bytes = await (mark.raw ? rawPhotoBytes : thumbnailBytes)(itemId, big ? "c1600x1600" : "large");
    const out = mark.watermark ? await watermark(bytes, appLocale(q.get("l")), !mark.final) : await plain(bytes);
    return new NextResponse(new Uint8Array(out), {
      headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600", "x-robots-tag": "noindex", "content-disposition": "inline" },
    });
  } catch (err) {
    return failed(err, "gallery.photo");
  }
}
