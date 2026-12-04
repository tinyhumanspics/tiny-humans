import { NextResponse } from "next/server";
import { z } from "zod";
import { allow } from "@/lib/rate-limit";
import { emailHashOf, normalizeEmail } from "@/lib/gallery/auth";
import { sendLoginCode } from "@/lib/gallery/family";
import { NO_STORE, failed, guard } from "@/lib/gallery/http";
import { readJson, TOO_LARGE } from "@/lib/security/body";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().max(254).email(), locale: z.enum(["en", "es"]).default("en") });

/** "Send my code" on /gallery: the same answer whether or not the email has a gallery (nobody can test emails). */
export async function POST(req: Request) {
  const { res } = await guard(req, "galleryCode", false);
  if (res) return res;
  const body = await readJson(req, 2_000);
  const parsed = body === TOO_LARGE ? null : schema.safeParse(body);
  if (!parsed?.success) return NextResponse.json({ error: "bad_email" }, { status: 400, headers: NO_STORE });
  const email = normalizeEmail(parsed.data.email);
  if (!(await allow("galleryCode", `email:${emailHashOf(email)}`))) return NextResponse.json({ ok: true }, { headers: NO_STORE });
  try {
    await sendLoginCode(email, parsed.data.locale);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "gallery.code");
  }
}
