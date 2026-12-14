import { NextResponse } from "next/server";
import { bookingRules } from "@/config/booking";
import { isAdmin } from "@/lib/admin/auth";
import { parsePeriod } from "@/lib/admin/dashboard-period";
import { getSlotCount } from "@/lib/admin/slots-server";
import { todayInZone } from "@/lib/booking/timezone";
import { sweepDeposits } from "@/lib/deposit/flow";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

/**
 * Owner only: booked, pending and open slots of a period (`?from=&to=` as on /api/admin/dashboard). Apart from the
 * other numbers because it reads the calendar: a slow Outlook never holds the dashboard back.
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const picked = parsePeriod(q.get("from"), q.get("to"), todayInZone(bookingRules.timeZone));
  if ("error" in picked) return NextResponse.json({ error: picked.error }, { status: 400 });
  try {
    // holds that ran out are released first, as when Leads opens, so both show the same families
    await sweepDeposits(new Date(), 20);
    return NextResponse.json(await getSlotCount(picked.period), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    log.error("admin.dashboard", "Could not count the slots", { error: err as Error });
    return NextResponse.json({ error: "Couldn't read your calendar. Please try again." }, { status: 503 });
  }
}
