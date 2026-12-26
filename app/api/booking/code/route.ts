import { NextResponse } from "next/server";
import { z } from "zod";
import { log } from "@/lib/log";
import { codeForBook } from "@/lib/pricing/server";
import { allow, clientIp } from "@/lib/rate-limit";
import { BODY_LIMITS, TOO_LARGE, readJson, tooLargeResponse } from "@/lib/security/body";

export const dynamic = "force-dynamic";
const NO_STORE = { "cache-control": "no-store" } as const;
const body = z.object({ code: z.string().trim().min(1).max(40) });

/**
 * POST /api/booking/code: a discount code typed on /book (owner, Dec 25) → what it takes off and on which bundles, so
 * the prices change right there, or why it can't be used (`reason`, a key of bookingRequest.code.errors).
 */
export async function POST(req: Request) {
  if (!(await allow("code", clientIp(req)))) return NextResponse.json({ reason: "rateLimited" }, { status: 429, headers: NO_STORE });
  const input = await readJson(req, BODY_LIMITS.small);
  if (input === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const p = body.safeParse(input);
  if (!p.success) return NextResponse.json({ reason: "notFound" }, { status: 400, headers: NO_STORE });
  try {
    const found = await codeForBook(p.data.code);
    return found.ok ? NextResponse.json({ code: found.code }, { headers: NO_STORE }) : NextResponse.json({ reason: found.reason }, { status: 404, headers: NO_STORE });
  } catch (err) {
    log.error("api.code", "Code not checked", { error: err as Error });
    return NextResponse.json({ reason: "generic" }, { status: 500, headers: NO_STORE });
  }
}
