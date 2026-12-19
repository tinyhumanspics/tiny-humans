import { NextResponse } from "next/server";
import { z } from "zod";
import { isAuthConfigured, newSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { passwordProblem } from "@/lib/admin/password";
import { PASSWORD_MAX } from "@/lib/admin/password-rules";
import { setPasswordFromLink } from "@/lib/admin/people";
import { log } from "@/lib/log";
import { allow, clientIp } from "@/lib/rate-limit";
import { readJson, TOO_LARGE, tooLargeResponse } from "@/lib/security/body";

export const dynamic = "force-dynamic";
const NO_STORE = { "cache-control": "no-store" };

const body = z.object({ token: z.string().max(100), password: z.string().max(PASSWORD_MAX * 4) }).strict();

/** Their link (owner, Dec 18): they choose their password and are signed in. */
export async function POST(req: Request) {
  if (!isAuthConfigured()) return NextResponse.json({ error: "Sign-in isn't set up yet." }, { status: 503, headers: NO_STORE });
  if (!(await allow("adminJoin", clientIp(req)))) return NextResponse.json({ error: "Too many tries. Please wait 15 minutes and try again." }, { status: 429, headers: NO_STORE });
  const raw = await readJson(req, 2048);
  if (raw === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const parsed = body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Something's missing. Please try again." }, { status: 400, headers: NO_STORE });
  const problem = passwordProblem(parsed.data.password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400, headers: NO_STORE });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "Sign-in isn't set up yet." }, { status: 503, headers: NO_STORE });
  try {
    const done = await setPasswordFromLink(parsed.data.token, parsed.data.password);
    if (!done) return NextResponse.json({ error: "This link expired or was already used. Ask Adrian for a new one." }, { status: 410, headers: NO_STORE });
    const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
    res.cookies.set(SESSION_COOKIE, await newSessionToken(done.signedInAt, done.id), sessionCookieOptions());
    return res;
  } catch (err) {
    log.error("admin.people", "Setting a password failed", { error: err as Error });
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
