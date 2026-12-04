import { NextResponse } from "next/server";
import { z } from "zod";
import { setFavorite } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const schema = z.object({ itemId: z.string().trim().min(1).max(200), on: z.boolean() });

/** A heart on a finished photo (their favorites). */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  const body = await readJson(req, 2_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "generic" }, { status: 400, headers: NO_STORE });
  try {
    return NextResponse.json({ favorites: await setFavorite(hash!, (await params).id, parsed.data.itemId, parsed.data.on) }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.favorite");
  }
}
