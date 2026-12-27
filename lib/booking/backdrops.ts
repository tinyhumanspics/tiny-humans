import "server-only";
import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { bookingBackdrops, type BookingBackdrops } from "@/lib/db/schema";
import { log } from "@/lib/log";

/** A booking's backdrops and the props for its looks after Cozy Wrap (owner, Dec 15), before and after a change. */
export interface Looks {
  picks: string[];
  props: string[];
}
export const NO_LOOKS: Looks = { picks: [], props: [] };

/** Preserve safe driver metadata for the logger; it discards the value-filled Drizzle message. */
const reason = (err: unknown) => (err instanceof Error ? err : new Error("query failed"));

/**
 * Saves the family's picks (replacing earlier ones) and, when given, the props for their looks after Cozy Wrap (left out =
 * kept). Throws on failure; the booking form's save is best effort.
 */
export async function saveBackdrops(bookingId: string, picks: string[], source: "booking" | "family" | "admin", props?: string[]): Promise<void> {
  const now = new Date();
  await getDb()
    .insert(bookingBackdrops)
    .values({ bookingId, picks, source, updatedAt: now, ...(props ? { props } : {}) })
    .onConflictDoUpdate({ target: bookingBackdrops.bookingId, set: { picks: sql`excluded.picks`, source, updatedAt: now, ...(props ? { props: sql`excluded.props` } : {}) } });
}

/** Picks made on the booking form (best effort: the booking is confirmed either way, and they're in the event + emails). */
export async function saveBookingBackdrops(bookingId: string, picks: string[] | undefined, reference: string): Promise<void> {
  if (!picks?.length) return;
  await saveBackdrops(bookingId, picks, "booking").catch((err) => log.error("booking.db", "Backdrop picks not saved", { reference, error: reason(err) }));
}

/** Picks of these bookings (empty if the table isn't there yet). */
export async function backdropsFor(bookingIds: string[]): Promise<BookingBackdrops[]> {
  if (!bookingIds.length) return [];
  return getDb()
    .select()
    .from(bookingBackdrops)
    .where(inArray(bookingBackdrops.bookingId, bookingIds))
    .catch((err) => {
      log.error("booking.db", "Could not load backdrop picks", { error: reason(err) });
      return [];
    });
}
