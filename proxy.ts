import { NextResponse, type NextRequest } from "next/server";
import { ATTRIBUTION_MAX_AGE, FBC_COOKIE, LAST_TOUCH_COOKIE, SOURCE_COOKIE, attributionFromRequest, decodeAttribution, encodeAttribution, isCampaign } from "@/lib/tracking/attribution";
import { PUBLIC_LOCALE_HEADER } from "@/i18n/config";
import { hasTrustedMutationOrigin } from "@/lib/security/origin";
import { SESSION_COOKIE } from "@/lib/admin/cookie";
import { isPersonCookie, personMayUse } from "@/lib/admin/families-only";

/**
 * Booking source capture (first touch). On a page visit, store where the family came from in a first-party,
 * httpOnly cookie set by the server (Safari keeps server-set cookies; script-set ones can expire after a day when
 * the link has a click id). The first touch is kept for 90 days; a plain "direct" first touch is replaced by a later
 * campaign touch. The last touch is the latest landing that came from somewhere (an ad, a link, another site), so it
 * survives the clicks to /book. The latest Meta click id is also kept (for the Conversions API).
 */
export function proxy(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/admin/") && !hasTrustedMutationOrigin(req)) {
    return NextResponse.json({ error: "This request didn't come from the owner area. Reload the page and try again." }, { status: 403 });
  }
  // someone the owner added: Families only (owner, Dec 18)
  if (req.nextUrl.pathname.startsWith("/api/admin/") && isPersonCookie(req.cookies.get(SESSION_COOKIE)?.value) && !personMayUse(req.nextUrl.pathname, req.method)) {
    return NextResponse.json({ error: "This part is for the owner." }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  const requestHeaders = new Headers(req.headers);
  const spanish = req.nextUrl.pathname === "/es" || req.nextUrl.pathname.startsWith("/es/");
  requestHeaders.set(PUBLIC_LOCALE_HEADER, spanish ? "es" : "en");
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  const isDocument =
    req.headers.get("sec-fetch-dest") === "document" ||
    (!req.headers.get("rsc") && !req.headers.get("next-router-prefetch") && (req.headers.get("accept") ?? "").includes("text/html"));
  if (req.method !== "GET" || !isDocument) return res;

  const cookie = { maxAge: ATTRIBUTION_MAX_AGE, httpOnly: true, sameSite: "lax" as const, secure: req.nextUrl.protocol === "https:", path: "/" };
  const touch = attributionFromRequest(req.nextUrl, req.headers.get("referer"));
  const existing = decodeAttribution(req.cookies.get(SOURCE_COOKIE)?.value);
  if (!existing || (!isCampaign(existing) && isCampaign(touch))) res.cookies.set(SOURCE_COOKIE, encodeAttribution(touch), cookie);
  if (isCampaign(touch) || !req.cookies.get(LAST_TOUCH_COOKIE)) res.cookies.set(LAST_TOUCH_COOKIE, encodeAttribution(touch), cookie);
  if (touch.fbclid) res.cookies.set(FBC_COOKIE, `fb.1.${Date.now()}.${touch.fbclid}`, cookie);
  return res;
}

export const config = {
  // Public pages get locale/attribution handling; owner API mutations get a same-origin CSRF check.
  matcher: ["/((?!api/|admin|_next/|.*\\..*).*)", "/api/admin/:path*"],
};
