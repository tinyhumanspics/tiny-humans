import { NextResponse } from "next/server";
import { appLocale } from "@/i18n/config";
import { familyGallery } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";

export const dynamic = "force-dynamic";

/** One of the signed-in parent's galleries: its step, the sneak peek photos and their picks. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  try {
    const locale = appLocale(new URL(req.url).searchParams.get("l"));
    return NextResponse.json({ gallery: await familyGallery(hash!, (await params).id, locale) }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.view");
  }
}
