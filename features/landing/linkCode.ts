import "server-only";
import { headers } from "next/headers";
import { log } from "@/lib/log";
import { codeForBook } from "@/lib/pricing/server";
import type { AppliedCode, GoneCode } from "@/lib/pricing/types";
import { allow, clientIp } from "@/lib/rate-limit";

/**
 * The discount code on an ad's link (/home-sweet-home?code=NEWYEAR15, owner, Dec 25), looked up before the page is sent,
 * so the lower prices are there from the first look. A code that can't be used shows the page's regular prices; one
 * whose spots are all taken ("first 5 families") says so.
 */
export type LinkCode = { code: AppliedCode; gone?: undefined } | { gone: GoneCode; code?: undefined };
export async function linkCode(search: Record<string, string | string[] | undefined>): Promise<LinkCode | null> {
  if (typeof search.code !== "string" || !search.code.trim()) return null;
  try {
    if (!(await allow("codeLink", clientIp({ headers: await headers() })))) return null;
    const found = await codeForBook(search.code);
    return found.ok ? { code: found.code } : found.gone ? { gone: found.gone } : null;
  } catch (err) {
    log.error("landing.code", "Code on the ad's link not checked", { error: err as Error });
    return null;
  }
}
