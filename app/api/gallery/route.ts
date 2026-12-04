import { NextResponse } from "next/server";
import { galleriesFor } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";

export const dynamic = "force-dynamic";

/** The signed-in parent's galleries (401 when signed out: the page shows the email box). */
export async function GET(req: Request) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  try {
    return NextResponse.json({ galleries: await galleriesFor(hash!) }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.list");
  }
}
