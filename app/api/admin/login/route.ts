import { NextResponse } from "next/server";
import { z } from "zod";
import { allow, clientIp } from "@/lib/rate-limit";
import { checkPassword, isAuthConfigured, newSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/admin/auth";
import { checkPersonPassword } from "@/lib/admin/people";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/**
 * Sign in with email and password (owner, Dec 18). Someone the owner added: their email and their own password. The
 * owner: the owner password (ADMIN_PASSWORD), with his email or none.
 */
const inputSchema = z.object({ email: z.string().max(320).optional(), password: z.string().min(1).max(1024) }).strict();
const NO_STORE = { "cache-control": "no-store" };

export async function POST(req: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json({ error: "The owner password isn't set up yet. Add ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Vercel." }, { status: 503 });
  }
  if (!(await allow("adminLogin", clientIp(req))) || !(await allow("adminLoginGlobal", "all"))) {
    return NextResponse.json({ error: "Too many sign-in attempts. Please wait 15 minutes and try again." }, { status: 429 });
  }
  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 2048) {
    return NextResponse.json({ error: "That sign-in request is too large." }, { status: 413, headers: NO_STORE });
  }
  const parsed = inputSchema.safeParse(await req.json().catch(() => null));
  const password = parsed.success ? parsed.data.password : "";
  const email = parsed.success ? (parsed.data.email ?? "").trim() : "";
  let person: { id: string } | null = null;
  try {
    person = email && password ? await checkPersonPassword(email, password) : null;
  } catch (err) {
    log.error("admin.login", "Couldn't check the person's password", { error: err as Error });
  }
  if (!person && !checkPassword(password)) {
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing
    return NextResponse.json({ error: "That email or password isn't right." }, { status: 401, headers: NO_STORE });
  }
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  res.cookies.set(SESSION_COOKIE, await newSessionToken(Date.now(), person?.id), sessionCookieOptions());
  return res;
}
