import "server-only";
import { graphFetch, GraphError } from "./graph";
import { microsoftConfig } from "./config";
import { reportFailure } from "@/lib/monitoring/report";

/** Reading busy times: normally under half a second. A try that hangs is dropped and made again (Dec 12, 2026: 30 s). */
const READ_TIMEOUTS_MS = [6_000, 10_000] as const;

/** What went wrong, in codes only. */
export const calendarErrorDetail = (err: unknown) =>
  err instanceof GraphError ? `HTTP ${err.status}${err.code ? ` ${err.code}` : ""}` : err instanceof Error ? err.name : "unknown error";

/** Failure log (brief 01): a session that can't reach Outlook is critical (the owner hears within a minute). */
export async function reportCalendar(what: string, err: unknown, critical: boolean) {
  await reportFailure("graph", `Outlook calendar: ${what} failed (${calendarErrorDetail(err)})`, { severity: critical ? "critical" : "error" });
}

/** A busy period on the Tiny Humans calendar (UTC instants). */
export interface BusyInterval {
  start: Date;
  end: Date;
  /** Outlook event id (lets a reschedule ignore the booking's own event). */
  eventId?: string;
}

interface GraphEvent {
  id: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  showAs?: string;
  isCancelled?: boolean;
}

const user = () => encodeURIComponent(microsoftConfig().calendarUser);

/**
 * Busy periods between two instants, live from Outlook: the check before a session is booked or moved. The calendar
 * families look at uses busyForCalendar (./calendar-copy), which doesn't depend on Outlook answering.
 */
export async function getBusyIntervals(from: Date, to: Date): Promise<BusyInterval[]> {
  try {
    return await readBusy(from, to);
  } catch (err) {
    await reportCalendar("checking a time", err, true);
    throw err;
  }
}

/** One read of the calendar (events marked "free" or cancelled are ignored). Reports nothing: the caller decides. */
export async function readBusy(from: Date, to: Date, timeoutsMs: readonly number[] = READ_TIMEOUTS_MS): Promise<BusyInterval[]> {
  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select: "id,start,end,showAs,isCancelled",
    $top: "250",
  });
  const out: BusyInterval[] = [];
  let next: string | undefined = `/users/${user()}/calendarView?${params}`;
  for (let page = 0; next && page < 10; page++) {
    const res: { value: GraphEvent[]; "@odata.nextLink"?: string } = await graphFetch(next, {
      headers: { Prefer: 'outlook.timezone="UTC"' },
      scope: "graph.calendar",
      timeoutsMs,
    });
    for (const e of res.value) {
      if (e.isCancelled || e.showAs === "free") continue;
      out.push({ start: new Date(e.start.dateTime + "Z"), end: new Date(e.end.dateTime + "Z"), eventId: e.id });
    }
    next = res["@odata.nextLink"];
  }
  // never a half-read calendar: the missing events would look like open times
  if (next) throw new GraphError(0, "TooManyEvents", "The calendar has more events than one read takes");
  return out;
}

export interface NewCalendarEvent {
  subject: string;
  bodyHtml: string;
  /** Local wall time "YYYY-MM-DDTHH:MM:00" in `timeZone`. */
  start: string;
  end: string;
  /** The whole day: `start` and `end` are then midnights, the end being the next day's. */
  allDay?: boolean;
  /** Windows time zone ID, e.g. "Eastern Standard Time". */
  timeZone: string;
  location: string;
  /** Makes creation idempotent: retries with the same id won't create a second event. */
  transactionId: string;
  /**
   * The owner's own to-dos (Dec 16) and the due dates (Dec 29): "free", so they never take a booking time (readBusy
   * skips free events), with their own reminder. Sessions leave these out: busy, reminder 2 hours before.
   */
  reminder?: { showAs: "free"; minutesBefore: number; what: string };
}

export async function createCalendarEvent(e: NewCalendarEvent): Promise<{ id: string }> {
  const created = await graphFetch<{ id: string }>(`/users/${user()}/events`, {
    method: "POST",
    scope: "graph.calendar",
    body: JSON.stringify({
      subject: e.subject,
      body: { contentType: "HTML", content: e.bodyHtml },
      start: { dateTime: e.start, timeZone: e.timeZone },
      end: { dateTime: e.end, timeZone: e.timeZone },
      ...(e.allDay ? { isAllDay: true } : {}),
      location: { displayName: e.location },
      showAs: e.reminder?.showAs ?? "busy",
      categories: ["Tiny Humans"],
      isReminderOn: true,
      reminderMinutesBeforeStart: e.reminder?.minutesBefore ?? 120,
      transactionId: e.transactionId,
    }),
  }).catch(async (err) => {
    await reportCalendar(e.reminder?.what ?? "adding a session", err, !e.reminder);
    throw err;
  });
  return { id: created.id };
}

export async function moveCalendarEvent(eventId: string, start: string, end: string, timeZone: string): Promise<void> {
  await graphFetch(`/users/${user()}/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    scope: "graph.calendar",
    body: JSON.stringify({ start: { dateTime: start, timeZone }, end: { dateTime: end, timeZone } }),
  }).catch(async (err) => {
    await reportCalendar("moving a session", err, true);
    throw err;
  });
}

/** Replaces the event's description (e.g. after the family changes their backdrop), and its location and title when given. */
export async function updateCalendarEventBody(eventId: string, bodyHtml: string, location?: string, subject?: string): Promise<void> {
  await graphFetch(`/users/${user()}/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    scope: "graph.calendar",
    body: JSON.stringify({ body: { contentType: "HTML", content: bodyHtml }, ...(location ? { location: { displayName: location } } : {}), ...(subject ? { subject } : {}) }),
  }).catch(async (err) => {
    await reportCalendar("updating a session's details", err, false);
    throw err;
  });
}

/** Deletes the event (treats "already gone" as success). */
export async function deleteCalendarEvent(eventId: string, what = "removing a session"): Promise<void> {
  try {
    await graphFetch(`/users/${user()}/events/${encodeURIComponent(eventId)}`, { method: "DELETE", scope: "graph.calendar" });
  } catch (err) {
    if (err instanceof GraphError && err.status === 404) return;
    await reportCalendar(what, err, false);
    throw err;
  }
}
