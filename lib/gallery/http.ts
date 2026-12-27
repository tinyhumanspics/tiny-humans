import "server-only";
import { NextResponse } from "next/server";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { log } from "@/lib/log";
import { allow, clientIp, type RuleName } from "@/lib/rate-limit";
import { galleryAuthReady, sessionEmailHash } from "./auth";
import { GalleryError } from "./family";

/** Shared by the /api/gallery routes: never cached, never indexed, no referrer. */
export const NO_STORE = { "cache-control": "no-store", "x-robots-tag": "noindex" };

const status: Record<GalleryError["code"], number> = { not_found: 404, closed: 409, full: 409, sent: 409, none: 400, photo: 404, unpaid: 402, other: 409 };

/** Rate limit + setup checks; then the signed-in email hash (null = not signed in: 401). */
export async function guard(req: Request, rule: RuleName, needsSession = true): Promise<{ hash: string | null; res?: NextResponse }> {
  if (!(await allow(rule, clientIp(req)))) return { hash: null, res: NextResponse.json({ error: "slow_down" }, { status: 429, headers: NO_STORE }) };
  if (!isDatabaseConfigured() || !galleryAuthReady()) return { hash: null, res: NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE }) };
  if (!needsSession) return { hash: null };
  const hash = await sessionEmailHash();
  if (!hash) return { hash: null, res: NextResponse.json({ error: "signed_out" }, { status: 401, headers: NO_STORE }) };
  return { hash };
}

/** A gallery error as the page understands it; anything else is logged. */
export function failed(err: unknown, scope: string): NextResponse {
  if (err instanceof GalleryError) return NextResponse.json({ error: err.code, limit: err.limit }, { status: status[err.code], headers: NO_STORE });
  if (isMissingTable(err)) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  log.error(scope, "Gallery request failed", { error: err as Error });
  return NextResponse.json({ error: "generic" }, { status: 500, headers: NO_STORE });
}
