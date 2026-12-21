import { NextResponse } from "next/server";
import { z } from "zod";
import { setBw, setPick } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const itemId = z.string().trim().min(1).max(200);
/** Choose or unchoose a photo, or (owner, Dec 20) black and white on one they chose. */
const schema = z.union([z.object({ itemId, chosen: z.boolean() }).strict(), z.object({ itemId, bw: z.boolean() }).strict()]);

/** Choose / unchoose one sneak peek photo, or black and white on it (saved right away, so nothing is lost; sent picks can't change). */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  const body = await readJson(req, 2_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "generic" }, { status: 400, headers: NO_STORE });
  try {
    const { id } = await params;
    const d = parsed.data;
    return NextResponse.json(await ("bw" in d ? setBw(hash!, id, d.itemId, d.bw) : setPick(hash!, id, d.itemId, d.chosen)), { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.pick");
  }
}
