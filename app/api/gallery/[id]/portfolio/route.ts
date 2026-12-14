import { NextResponse } from "next/server";
import { declinePortfolio } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";

export const dynamic = "force-dynamic";

/** "No, thanks" to adding their photos to the portfolio (the second ask, after they send their picks). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  try {
    await declinePortfolio(hash!, (await params).id);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.portfolio");
  }
}
