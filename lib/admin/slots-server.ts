import "server-only";
import { and, desc, eq, gt, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { getAvailabilityRules } from "@/lib/availability/server";
import { getBookingProvider } from "@/lib/booking/server";
import { addDaysKey, todayInZone, zonedTimeToUtc } from "@/lib/booking/timezone";
import { getDb } from "@/lib/db/client";
import { bookingRequests, bookings, dueDateReservations } from "@/lib/db/schema";
import { heldForDeposit } from "@/lib/deposit/server";
import { getCatalog } from "@/lib/pricing/server";
import type { DashboardPeriod } from "./dashboard-period";
import { openDaysOf, pendingRequests, usualShootMinutes, type SlotCount } from "./slots";

/**
 * Booked, pending and open slots of a period. Open ones come from the same calendar families see on /book (Outlook,
 * opening hours, minimum notice, trip days), so the count never promises a time the website wouldn't give.
 */
export async function getSlotCount(period: DashboardPeriod, now = new Date()): Promise<SlotCount> {
  const tz = bookingRules.timeZone;
  const today = todayInZone(tz, now);
  const inPeriod = (date: string) => date >= period.from && date <= period.to;
  const db = getDb();
  const [rules, catalog, sessions, requests, due] = await Promise.all([
    getAvailabilityRules(),
    getCatalog(),
    db
      .select({ date: bookings.sessionDate, start: bookings.sessionStart, end: bookings.sessionEnd, status: bookings.status, phone: bookings.phone, held: sql<boolean>`${heldForDeposit(now)}`.mapWith(Boolean) })
      .from(bookings)
      .where(and(ne(bookings.status, "cancelled"), eq(bookings.isTest, false), gte(bookings.sessionDate, period.from < today ? period.from : today))),
    db
      .select({ date: bookingRequests.slotDate, start: bookingRequests.startsAt, end: bookingRequests.endsAt, mobile: bookingRequests.mobile })
      .from(bookingRequests)
      .where(and(eq(bookingRequests.status, "new"), eq(bookingRequests.type, "date"), gt(bookingRequests.startsAt, now)))
      .orderBy(desc(bookingRequests.createdAt)),
    db
      .select({ id: dueDateReservations.id })
      .from(dueDateReservations)
      .where(and(inArray(dueDateReservations.status, ["reserved", "scheduling"]), ne(dueDateReservations.depositStatus, "unpaid"), gte(dueDateReservations.dueDate, period.from), lte(dueDateReservations.dueDate, period.to))),
  ]);
  const onSale = catalog.filter((b) => b.active !== false);
  const shootMinutes = usualShootMinutes(onSale.map((b) => b.durationMinutes));
  const bundle = onSale.find((b) => b.durationMinutes === shootMinutes);
  const gapMinutes = rules.limits.bufferMinutes;

  const coming = sessions.filter((s) => s.start > now);
  const pending = pendingRequests(requests.flatMap((r) => (r.date && r.start && r.end ? [{ date: r.date, start: r.start, end: r.end, mobile: r.mobile }] : [])), coming);

  const last = addDaysKey(today, rules.limits.bookingWindowDays);
  const from = period.from > today ? period.from : today;
  const to = period.to < last ? period.to : last;
  const days = bundle && from <= to ? await getBookingProvider().getAvailability({ bundleId: bundle.id, from, to }) : [];
  const openDays = openDaysOf(days, pending, gapMinutes, (date, time) => zonedTimeToUtc(date, time, tz));
  const mine = sessions.filter((s) => inPeriod(s.date));
  return {
    booked: mine.filter((s) => s.status !== "pending").length,
    waiting: pending.filter((r) => inPeriod(r.date)).length,
    deposit: mine.filter((s) => s.held).length,
    left: openDays.reduce((n, d) => n + d.left, 0),
    openDays,
    due: due.length,
    shootMinutes,
    gapMinutes,
  };
}
