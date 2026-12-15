import { after, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/db/client";
import { afterBackdropChange } from "@/lib/booking/backdrop-page";
import { BookingError } from "@/lib/booking/errors";
import { backdropPicks, propPicks } from "@/lib/booking/validation";
import { saveLinkBackdrops } from "@/lib/deposit/flow";
import { depositLinkReference } from "@/lib/deposit/request";
import { log } from "@/lib/log";
import { allow, clientIp } from "@/lib/rate-limit";
import { BODY_LIMITS, TOO_LARGE, readJson, tooLargeResponse } from "@/lib/security/body";
import en from "@/messages/en.json";

export const dynamic = "force-dynamic";

/**
 * POST /api/booking/deposit/backdrops { b, k, picks, props? }: a family picks their backdrops on the link the owner sent
 * them (a booking made in /admin → Quotes / Booking), right after the deposit, and the props for their looks after Cozy
 * Wrap (owner, Dec 15). At most the bundle's setups count (props: one less). A change emails the studio and updates the
 * Outlook event, as on the Prepare page.
 */
export async function POST(req: Request) {
  if (!(await allow("depositPost", clientIp(req)))) return NextResponse.json({ error: "Too many requests. Please wait a few minutes.", code: "rate_limited" }, { status: 429 });
  const input = await readJson(req, BODY_LIMITS.small);
  if (input === TOO_LARGE) return tooLargeResponse();
  const body = input as { b?: unknown; k?: unknown; picks?: unknown; props?: unknown } | null;
  const reference = depositLinkReference(body?.b, body?.k);
  const picks = backdropPicks.safeParse(body?.picks);
  const props = propPicks.optional().safeParse(body?.props);
  if (!reference || !isDatabaseConfigured()) return NextResponse.json({ error: en.bookingFlow.depositReturn.invalidTitle, code: "invalid_request" }, { status: 400 });
  if (!picks.success) return NextResponse.json({ error: picks.error.issues[0]?.message ?? "Pick a backdrop.", code: "invalid_request" }, { status: 400 });
  if (!props.success) return NextResponse.json({ error: props.error.issues[0]?.message ?? "Pick a prop.", code: "invalid_request" }, { status: 400 });
  try {
    const { saved, before, row } = await saveLinkBackdrops(reference, picks.data, props.data);
    after(() => afterBackdropChange(row, before, saved));
    return NextResponse.json({ picks: saved.picks, props: saved.props }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof BookingError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    log.error("api.deposit", "Link backdrops not saved", { reference, error: err as Error });
    return NextResponse.json({ error: en.bookingFlow.depositReturn.error, code: "server_error" }, { status: 500 });
  }
}
