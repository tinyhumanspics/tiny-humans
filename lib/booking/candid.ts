import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { getAvailabilityRules } from "@/lib/availability/server";
import { getDb, isOverlapViolation } from "@/lib/db/client";
import { bookings, type Booking } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { getBusyIntervals, moveCalendarEvent } from "@/lib/microsoft/calendar";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";
import { getCatalog } from "@/lib/pricing/server";
import { addonsFor, setAddonLine } from "./addons";
import { freeAfter } from "./availability";
import { BookingError } from "./errors";
import { FILM_KIND, filmLine, type AddonLine } from "./extra-babies";
import { shiftBookingPhotos } from "./extras";
import { busyExcluding, localDate, localTime } from "./reschedule";
import { graphLocalDateTime, zonedTimeToUtc } from "./timezone";

/**
 * Candid photos (the Tiny Life add-on) added to or taken off a booking in Leads (owner, Dec 16): its line on the pay
 * link, its photos in the gallery, and its minutes on the session, so the calendar event ends that much later (or
 * earlier). Adding needs the time after the session free. Returns whether anything changed.
 */
export async function saveOwnerCandid(row: Booking, on: boolean): Promise<boolean> {
  if (row.status === "cancelled") throw new BookingError("invalid_request", "This booking is cancelled.");
  const now = ((await addonsFor([row.id])).get(row.id) ?? []).find((a) => a.kind === FILM_KIND) ?? null;
  if (on === Boolean(now)) return false;
  let line: AddonLine | null = null;
  if (on) {
    const bundle = (await getCatalog()).find((b) => b.id === row.packageId);
    line = bundle ? filmLine(bundle, true) : null;
    if (!line) throw new BookingError("invalid_request", "Candid photos are off for this bundle. Turn them on in Pricing first.");
  }
  const minutes = (line?.extraMinutes ?? 0) - (now?.extraMinutes ?? 0);
  const undo = minutes ? await moveEnd(row, minutes) : null;
  try {
    await setAddonLine(row.id, FILM_KIND, line);
  } catch (err) {
    if (undo) await undo().catch((e) => log.error("booking.candid", "Could not put the session's end back", { reference: row.bookingReference, error: e as Error }));
    throw err;
  }
  const photos = (line?.extraPhotos ?? 0) - (now?.extraPhotos ?? 0);
  if (photos) await shiftBookingPhotos(row, photos);
  log.info("booking.candid", on ? "Candid photos added" : "Candid photos taken off", { reference: row.bookingReference, minutes });
  return true;
}

/**
 * Moves the session's end by `minutes`: Outlook first (nothing changes if that fails), then the booking (the event is
 * put back if that fails). A session still to come gets longer only when the added time is free. Returns how to undo.
 */
async function moveEnd(row: Booking, minutes: number): Promise<() => Promise<void>> {
  const tz = row.timezone || bookingRules.timeZone;
  const newEnd = new Date(row.sessionEnd.getTime() + minutes * 60_000);
  if (minutes > 0 && row.sessionEnd.getTime() > Date.now()) {
    let free: boolean;
    try {
      const [rules, busy] = await Promise.all([getAvailabilityRules(), busyExcluding(row, row.sessionDate, row.sessionDate, getBusyIntervals)]);
      const blocks = rules.blocks.filter((b) => b.date === row.sessionDate).map((b) => ({ start: zonedTimeToUtc(b.date, b.start, tz), end: zonedTimeToUtc(b.date, b.end, tz) }));
      free = freeAfter(row.sessionEnd, newEnd, [...busy, ...blocks], rules.limits.bufferMinutes);
    } catch (err) {
      log.error("booking.candid", "Calendar check failed", { reference: row.bookingReference, error: err as Error });
      throw new BookingError("calendar_unavailable", "We couldn't check your calendar just now. Nothing changed. Please try again in a minute.");
    }
    if (!free) throw new BookingError("slot_unavailable", `The ${minutes} minutes after this session aren't free (another session, a calendar event or a time block). Move the session first, then add candid photos.`);
  }
  const at = (d: Date) => graphLocalDateTime(localDate(d, tz), localTime(d, tz));
  const outlook = Boolean(row.outlookEventId) && isMicrosoftConfigured();
  const eventEnd = async (end: Date) => {
    if (outlook) await moveCalendarEvent(row.outlookEventId!, at(row.sessionStart), at(end), bookingRules.graphTimeZone);
  };
  try {
    await eventEnd(newEnd);
  } catch (err) {
    log.error("booking.candid", "Outlook update failed; booking unchanged", { reference: row.bookingReference, error: err as Error });
    throw new BookingError("calendar_unavailable", "We couldn't update your calendar just now. Nothing changed. Please try again in a minute.");
  }
  const setEnd = async (end: Date) => {
    const [u] = await getDb()
      .update(bookings)
      .set({ sessionEnd: end, updatedAt: new Date() })
      .where(and(eq(bookings.id, row.id), ne(bookings.status, "cancelled")))
      .returning({ id: bookings.id });
    if (!u) throw new Error("booking changed");
  };
  try {
    await setEnd(newEnd);
  } catch (err) {
    log.error("booking.candid", "Saving the new end failed; moving the Outlook event back", { reference: row.bookingReference, error: err as Error });
    await eventEnd(row.sessionEnd).catch((e) => log.error("booking.candid", "Could not move the Outlook event back", { reference: row.bookingReference, error: e as Error }));
    if (isOverlapViolation(err)) throw new BookingError("slot_unavailable", "The time after this session isn't free (another session). Move the session first, then add candid photos.");
    throw new BookingError("server_error", "We couldn't save it. Nothing changed. Please try again.");
  }
  return async () => {
    await setEnd(row.sessionEnd);
    await eventEnd(row.sessionEnd);
  };
}
