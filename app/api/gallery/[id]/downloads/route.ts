import { NextResponse } from "next/server";
import { z } from "zod";
import { downloadsFor } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const schema = z.object({ itemIds: z.array(z.string().trim().min(1).max(200)).min(1).max(200) });

/**
 * "Save to my phone" / "Download all / selected": OneDrive's short-lived download addresses for those finished photos
 * (paid families only). The browser fetches the files itself (OneDrive allows it), then shares or zips them.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { hash, res } = await guard(req, "gallery");
  if (res) return res;
  const body = await readJson(req, 40_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "generic" }, { status: 400, headers: NO_STORE });
  try {
    return NextResponse.json({ files: await downloadsFor(hash!, (await params).id, parsed.data.itemIds) }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.downloads");
  }
}
