import { NextResponse } from "next/server";
import { z } from "zod";
import { checkCode, emailHashOf, startSession } from "@/lib/gallery/auth";
import { galleriesFor } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().max(254).email(), code: z.string().trim().max(12) });

/** "Open my photos": the code from the email. Right: the session cookie and their galleries. */
export async function POST(req: Request) {
  const { res } = await guard(req, "galleryLogin", false);
  if (res) return res;
  const body = await readJson(req, 2_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "wrong", left: 0 }, { status: 400, headers: NO_STORE });
  try {
    const hash = emailHashOf(parsed.data.email);
    const check = await checkCode(hash, parsed.data.code.replace(/\D/g, ""));
    if (!check.ok) return NextResponse.json({ error: check.reason, ...(check.reason === "wrong" ? { left: check.left } : {}) }, { status: 400, headers: NO_STORE });
    const out = NextResponse.json({ galleries: await galleriesFor(hash) }, { headers: NO_STORE });
    startSession(out, hash);
    return out;
  } catch (err) {
    return failed(err, "gallery.login");
  }
}
