import { NextResponse } from "next/server";
import { z } from "zod";
import { setFamilyLink } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const schema = z.object({ on: z.boolean(), locale: z.enum(["en", "es"]).default("en") });

/** "Share with family": make a new view-only link (the old one stops working) or turn it off. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  const body = await readJson(req, 2_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "generic" }, { status: 400, headers: NO_STORE });
  try {
    return NextResponse.json({ link: await setFamilyLink(hash!, (await params).id, parsed.data.on, parsed.data.locale) }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.link");
  }
}
