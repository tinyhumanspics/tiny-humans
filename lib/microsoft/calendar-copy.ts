import "server-only";
import { eq, lt } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { getDb, isDatabaseConfigured } from "@/lib/db/client";
import { calendarCopyTable } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { reportFailure } from "@/lib/monitoring/report";
import { calendarErrorDetail, readBusy, reportCalendar, type BusyInterval } from "./calendar";

/**
 * The booking calendar must open even when Microsoft doesn't answer (owner, Dec 12, 2026: December looked fully
 * booked). Healthy visits keep a copy of the owner's busy times in Neon; when Outlook is slow or down, families see
 * their open days from that copy. Site bookings and request holds always come live from Neon on top of it, and a
 * session is only ever booked or moved after a live check (getBusyIntervals), so an old copy can't double-book.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** How long a family waits for Outlook before the copy is used (it normally answers in half a second). */
export const LIVE_WAIT_MS = 3_000;
/** The copy is read again when it's older than this and someone visits (plus once a day: the health check). */
export const REFRESH_MS = 5 * MINUTE;
/** Outlook has been failing for a whole day: the owner gets an alert, not just the line in the daily report. */
export const ALERT_AGE_MS = DAY;
/** Older than this, the copy isn't trusted anymore: the page says so, with Try again and our number. */
export const MAX_AGE_MS = 3 * DAY;
/** The copy reaches past the last day the calendar can show. */
const AHEAD_MS = (bookingRules.limits.maxWindowDays + 35) * DAY;

interface SavedCopy {
  busy: BusyInterval[];
  readAt: Date;
}

/** The copy, when it's recent enough and reaches `to`; null otherwise. Never throws. */
async function savedCopy(from: Date, to: Date, now: Date): Promise<SavedCopy | null> {
  if (!isDatabaseConfigured()) return null;
  try {
    const [row] = await getDb().select().from(calendarCopyTable).where(eq(calendarCopyTable.id, 1)).limit(1);
    if (!row || row.untilAt < to || now.getTime() - row.readAt.getTime() > MAX_AGE_MS) return null;
    const busy = row.busy.map(([start, end, eventId]) => ({ start: new Date(start), end: new Date(end), eventId })).filter((b) => b.end > from && b.start < to);
    return { busy, readAt: row.readAt };
  } catch (err) {
    log.error("calendar.copy", "Saved calendar copy not readable", { error: err as Error });
    return null;
  }
}

/** Busy times for the calendar families look at: live from Outlook, or the saved copy when it's slow or down. */
export async function busyForCalendar(from: Date, to: Date): Promise<BusyInterval[]> {
  const live = readBusy(from, to).then(
    (busy) => ({ ok: true as const, busy }),
    (err: unknown) => ({ ok: false as const, err }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LIVE_WAIT_MS);
  });
  const first = await Promise.race([live, slow]);
  clearTimeout(timer);
  if (first?.ok) return first.busy;

  const now = new Date();
  const copy = await savedCopy(from, to, now);
  if (copy) {
    const old = now.getTime() - copy.readAt.getTime() > ALERT_AGE_MS;
    await reportFailure(
      "graph",
      old
        ? "Outlook hasn't answered for over a day. Families still see open days from the saved copy, which stops after 3 days"
        : `Outlook was slow or down, so families saw open days from the saved copy (${first ? calendarErrorDetail(first.err) : "slow"})`,
      { severity: old ? "critical" : "warning" },
    );
    return copy.busy;
  }

  // no copy to show: Outlook's second try is all that's left
  const last = await live;
  if (last.ok) return last.busy;
  await reportCalendar("reading open days", last.err, true);
  throw last.err;
}

/** When this server last looked at the copy's age, so most visits cost nothing. */
let lastLook = 0;

/** Reads the whole calendar again when the copy is older than REFRESH_MS. Runs after the response; never throws. */
export async function refreshCalendarCopy(now = new Date()): Promise<void> {
  if (!isDatabaseConfigured() || now.getTime() - lastLook < REFRESH_MS) return;
  lastLook = now.getTime();
  try {
    const db = getDb();
    const [row] = await db.select({ readAt: calendarCopyTable.readAt }).from(calendarCopyTable).where(eq(calendarCopyTable.id, 1)).limit(1);
    if (row && now.getTime() - row.readAt.getTime() < REFRESH_MS) return;
    const untilAt = new Date(now.getTime() + AHEAD_MS);
    const read = await readBusy(new Date(now.getTime() - 2 * DAY), untilAt, [15_000]);
    const values = { busy: read.map((b): [string, string, string] => [b.start.toISOString(), b.end.toISOString(), b.eventId ?? ""]), untilAt, readAt: now };
    await db
      .insert(calendarCopyTable)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: calendarCopyTable.id, set: values, setWhere: lt(calendarCopyTable.readAt, now) });
  } catch (err) {
    log.error("calendar.copy", "Saved calendar copy not refreshed", { error: err as Error });
    await reportFailure("graph", `Outlook calendar: the saved copy wasn't refreshed (${calendarErrorDetail(err)})`, { severity: "warning" });
  }
}
