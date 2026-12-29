import "server-only";
import { after } from "next/server";
import { and, eq, gte, inArray, isNotNull, or } from "drizzle-orm";
import { bookingRules, DUE_DATE_EVENT } from "@/config/booking";
import { site } from "@/config/site";
import { formatLongDate } from "@/lib/booking/dates";
import { calendarOn } from "@/lib/booking/mode";
import { eventTable } from "@/lib/booking/templates";
import { addDaysKey, graphLocalDateTime, todayInZone } from "@/lib/booking/timezone";
import { getDb, isDatabaseConfigured } from "@/lib/db/client";
import { bookings, dueDateReservations, type DueDateReservation } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { createCalendarEvent, deleteCalendarEvent } from "@/lib/microsoft/calendar";
import { daysBetweenDateKeys } from "@/lib/validation/date-key";

const RESERVED = ["reserved", "scheduling", "scheduled"];
const EXPECTING = ["", "1 baby", "Twins", "Triplets"];

/**
 * Whether a due date belongs on the calendar: reserved, and still there once a session is booked to hold their day. A
 * session on or before the due date means the baby came early, so there's no date left to wait for; a cancelled or
 * deleted session has nobody to wait for.
 */
function wanted(row: DueDateReservation, session: { status: string; date: string } | null): boolean {
  if (!RESERVED.includes(row.status)) return false;
  if (row.status !== "scheduled") return true;
  return session !== null && session.status !== "cancelled" && session.date > row.dueDate;
}

/** The alert's minutes before midnight of the due date: a week before at 9:00 am, or the day before when it's closer than that. */
function alertMinutes(dueDate: string, today: string): number {
  const daysBefore = (daysBetweenDateKeys(today, dueDate) ?? 0) > DUE_DATE_EVENT.alertDaysBefore ? DUE_DATE_EVENT.alertDaysBefore : 1;
  return daysBefore * 1440 - DUE_DATE_EVENT.alertHour * 60;
}

/** The whole due date, marked free: the day stays open for other families. Same calendar and color as the sessions. */
async function putInCalendar(row: DueDateReservation, today: string): Promise<string> {
  const { id } = await createCalendarEvent({
    subject: `Due date - ${row.parentName} - ${row.packageName}`,
    bodyHtml: `${eventTable([
      ["Due date", formatLongDate(row.dueDate)],
      ["Parent / guardian", row.parentName],
      ["Phone", row.phone],
      ["Email", row.email],
      ["Package", row.packageName],
      ["Expecting", EXPECTING[row.babyCount]],
      ["Notes", row.notes ?? undefined],
      ["Reservation", row.reference],
    ])}<p>Text them to see how they're doing. When the baby arrives, book their session in <a href="${site.url.replace(/\/$/, "")}/admin/leads?view=due">Leads → Due dates</a>.</p>`,
    start: graphLocalDateTime(row.dueDate, "00:00"),
    end: graphLocalDateTime(addDaysKey(row.dueDate, 1), "00:00"),
    allDay: true,
    timeZone: bookingRules.graphTimeZone,
    location: "",
    // two runs at the same moment add it once
    transactionId: `due-${row.id}-${today}`,
    reminder: { showAs: "free", minutesBefore: alertMinutes(row.dueDate, today), what: "adding a due date" },
  });
  return id;
}

/** Takes a reservation's due date off the calendar. Never throws (the failure is reported; the daily run tries again). */
export async function takeDueOffCalendar(row: Pick<DueDateReservation, "id" | "calendarEventId">): Promise<boolean> {
  if (!row.calendarEventId || !calendarOn()) return false;
  try {
    await deleteCalendarEvent(row.calendarEventId, "removing a due date");
    await getDb().update(dueDateReservations).set({ calendarEventId: null }).where(eq(dueDateReservations.id, row.id));
    return true;
  } catch {
    return false;
  }
}

/**
 * Every reserved due date from today on is on the owner's calendar (owner, Dec 29), and the ones that aren't happening
 * come off. Runs when a spot is reserved, when Due dates opens and once a day, so one Outlook missed is added later. An
 * event the owner deletes himself in Outlook stays deleted. Never throws; returns how many were added or taken off.
 */
export async function syncDueCalendar(now = new Date()): Promise<number> {
  if (!isDatabaseConfigured() || !calendarOn()) return 0;
  const today = todayInZone(bookingRules.timeZone, now);
  let changed = 0;
  try {
    const db = getDb();
    const rows = await db
      .select({ row: dueDateReservations, status: bookings.status, date: bookings.sessionDate })
      .from(dueDateReservations)
      .leftJoin(bookings, eq(bookings.id, dueDateReservations.bookingId))
      .where(and(gte(dueDateReservations.dueDate, today), or(inArray(dueDateReservations.status, RESERVED), isNotNull(dueDateReservations.calendarEventId))));
    for (const { row, status, date } of rows) {
      const keep = wanted(row, status && date ? { status, date } : null);
      if (keep === Boolean(row.calendarEventId)) continue;
      if (!keep) {
        if (await takeDueOffCalendar(row)) changed++;
        continue;
      }
      let eventId: string;
      try {
        eventId = await putInCalendar(row, today);
      } catch {
        break; // Outlook isn't answering (reported): the next run adds the rest
      }
      try {
        await db.update(dueDateReservations).set({ calendarEventId: eventId }).where(eq(dueDateReservations.id, row.id));
        changed++;
      } catch (err) {
        // not kept = it would be added again tomorrow
        await deleteCalendarEvent(eventId, "removing a due date").catch(() => undefined);
        throw err;
      }
    }
  } catch (err) {
    log.error("due", "Due dates not matched with the calendar", { error: err instanceof Error ? err : new Error("query failed") });
  }
  return changed;
}

/** The same, once the response has gone out: Outlook never slows a reservation or a page. */
export function scheduleDueCalendar(): void {
  const run = () => syncDueCalendar();
  try {
    after(run);
  } catch {
    // outside a request (scripts): just run it
    void run();
  }
}
