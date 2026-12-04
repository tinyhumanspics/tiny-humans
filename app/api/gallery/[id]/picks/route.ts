import { NextResponse } from "next/server";
import { z } from "zod";
import { setPick } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const schema = z.object({ itemId: z.string().trim().min(1).max(200), chosen: z.boolean() });

/** Choose / unchoose one sneak peek photo (saved right away, so nothing is lost; sent picks can't change). */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  const body = await readJson(req, 2_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "generic" }, { status: 400, headers: NO_STORE });
  try {
    return NextResponse.json({ picks: await setPick(hash!, (await params).id, parsed.data.itemId, parsed.data.chosen) }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.pick");
  }
}
