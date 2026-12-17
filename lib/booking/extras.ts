import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { bookingBackdrops, bookingPayments, bookingTerms, bookingTopups, type Booking } from "@/lib/db/schema";
import { getAvailabilityRules } from "@/lib/availability/server";
import { setupsOf } from "@/config/backdrops";
import { extraLooksOf, lookChoices, propsAllowed } from "@/config/props";
import { getExtrasSettings } from "@/lib/photo-extras/server";
import { backdropsFor } from "./backdrops";
import { getCatalog } from "@/lib/pricing/server";
import { addonsFor, setAddonLine } from "./addons";
import { BookingError } from "./errors";
import { EXTRA_LOOK_KIND, EXTRA_PHOTO_KIND, type AddonLine } from "./extra-babies";
import { extraLookLine, extraPhotoLine, extrasIn, lookOfferOf, shiftPhotos, topupOwedCents, type LookOffer } from "./extras-lines";
import { photosLabelOf } from "./terms";

/** The most photos the owner can add in Leads at once (the gallery's own limit for photo extras is 100). */
export const MAX_ADDED_PHOTOS = 100;

/**
 * Sets a booking's extra looks and/or the photos the owner added (owner, Dec 15). A line already on the booking keeps
 * its own price (a new price in Pricing is for new extras); the booking's photo count moves with the extra photos, so
 * the gallery lets them choose that many more. Returns whether anything changed.
 */
export async function saveExtras(row: Booking, next: { looks?: number; photos?: number }, prices: { look: LookOffer | null; photoCents: number | null }): Promise<boolean> {
  const now = extrasIn((await addonsFor([row.id])).get(row.id) ?? []);
  let photosDelta = 0;
  let changed = false;
  if (next.looks !== undefined && next.looks !== (now.look?.quantity ?? 0)) {
    let line: AddonLine | null = null;
    if (next.looks > 0) {
      const unit = now.look?.unitPriceCents ?? prices.look?.priceCents;
      const each = now.look ? Math.round(now.look.extraPhotos / now.look.quantity) : prices.look?.photos;
      if (unit === undefined || each === undefined) throw new BookingError("invalid_request", "Extra looks aren't offered with this bundle. Turn them on in Pricing first.");
      line = extraLookLine(next.looks, unit, each);
    }
    await setAddonLine(row.id, EXTRA_LOOK_KIND, line);
    photosDelta += (line?.extraPhotos ?? 0) - (now.look?.extraPhotos ?? 0);
    changed = true;
  }
  if (next.photos !== undefined && next.photos !== (now.photo?.quantity ?? 0)) {
    let line: AddonLine | null = null;
    if (next.photos > 0) {
      const unit = now.photo?.unitPriceCents ?? prices.photoCents;
      if (unit === null || unit === undefined) throw new BookingError("invalid_request", "Set the price per extra photo first: Pricing → Photo extras.");
      line = extraPhotoLine(Math.min(next.photos, MAX_ADDED_PHOTOS), unit);
    }
    await setAddonLine(row.id, EXTRA_PHOTO_KIND, line);
    photosDelta += (line?.extraPhotos ?? 0) - (now.photo?.extraPhotos ?? 0);
    changed = true;
  }
  if (photosDelta) await shiftBookingPhotos(row, photosDelta);
  return changed;
}

/** The booking's promised photo count (booking_terms) moved by the added photos; a booking without terms gets a row. */
export async function shiftBookingPhotos(row: Booking, delta: number): Promise<void> {
  const db = getDb();
  const [terms] = await db.select().from(bookingTerms).where(eq(bookingTerms.bookingId, row.id)).limit(1);
  const label = shiftPhotos(photosLabelOf(row, terms), delta) || null;
  if (terms) {
    await db.update(bookingTerms).set({ photosLabel: label }).where(eq(bookingTerms.bookingId, row.id));
    return;
  }
  const notice = (await getAvailabilityRules()).limits.rescheduleNoticeHours;
  await db.insert(bookingTerms).values({ bookingId: row.id, noticeHours: notice, photosLabel: label }).onConflictDoNothing();
}

/** The props included with a booking's bundle (one per look after Cozy Wrap). */
export const includedProps = (row: Booking) => propsAllowed(setupsOf(row.packageInclusions ?? []));

const setupsOfRow = (row: Booking) => setupsOf(row.packageInclusions ?? []);

/**
 * What a family may do with extra looks on their own pages (Prepare page, pay link): add them while their bundle
 * offers them and they still pay after (none once paid in full; the owner can still add one in Leads).
 */
export async function familyLooks(row: Booking): Promise<{ offer: LookOffer | null; paid: boolean }> {
  // only bundles with props after Cozy Wrap; on Tiny Life at Home the owner adds looks in Leads
  if (includedProps(row) <= 0) return { offer: null, paid: false };
  const [catalog, payment] = await Promise.all([getCatalog().catch(() => []), paymentOf(row.id).catch(() => undefined)]);
  const paid = payment?.status === "paid";
  return { offer: paid ? null : lookOfferOf(catalog.find((b) => b.id === row.packageId), setupsOfRow(row)), paid };
}

/** The extra looks a family's saved props add up to (props past the included ones). Returns whether they changed. */
export async function syncExtraLooks(row: Booking, props: number, offer: LookOffer | null): Promise<boolean> {
  return saveExtras(row, { looks: extraLooksOf(props, includedProps(row)) }, { look: offer, photoCents: null });
}

/**
 * The owner's taps in Leads (owner, Dec 15): the family's props (past the included ones = extra looks, the same
 * drawings they see; on Tiny Life at Home any of the four looks, Cozy Wrap too, each an extra look) and/or how many
 * edited photos to add, at the gallery's price per extra photo.
 */
export async function saveOwnerExtras(row: Booking, input: { props?: string[]; photos?: number }): Promise<boolean> {
  if (row.status === "cancelled") throw new BookingError("invalid_request", "This booking is cancelled.");
  const setups = setupsOfRow(row);
  const included = propsAllowed(setups);
  const choices = lookChoices(setups);
  const [catalog, settings, lines] = await Promise.all([getCatalog().catch(() => []), getExtrasSettings().catch(() => null), addonsFor([row.id])]);
  const offer = lookOfferOf(catalog.find((b) => b.id === row.packageId), setups);
  const priced = settings?.extraPhotoCents ? settings.extraPhotoCents : null;
  let looks: number | undefined;
  if (input.props) {
    if (!choices.length) throw new BookingError("invalid_request", "This bundle has one look, so there are no props to pick.");
    const props = choices.filter((p) => input.props!.includes(p));
    const most = offer || extrasIn(lines.get(row.id) ?? []).look ? choices.length : included;
    if (props.length > most) throw new BookingError("invalid_request", `Pick up to ${most}. Extra looks are off for this bundle in Pricing.`);
    const [old] = await backdropsFor([row.id]);
    const now = new Date();
    await getDb()
      .insert(bookingBackdrops)
      .values({ bookingId: row.id, picks: old?.picks ?? [], props, updatedAt: now })
      .onConflictDoUpdate({ target: bookingBackdrops.bookingId, set: { props, updatedAt: now } });
    looks = extraLooksOf(props.length, included);
  }
  return saveExtras(row, { looks, photos: input.photos }, { look: offer, photoCents: priced });
}

const paymentOf = async (bookingId: string) => (await getDb().select().from(bookingPayments).where(eq(bookingPayments.bookingId, bookingId)).limit(1))[0];

/** A booking paid in full, then extras were added: what the pay link still charges for them (0 = nothing; null = not paid in full). */
export async function extrasOwedAfterPaid(row: Booking, dueCents: number): Promise<number | null> {
  const payment = await paymentOf(row.id);
  if (payment?.status !== "paid") return null;
  return topupOwedCents({ dueCents, paidCents: payment.amountCents, topupsPaidCents: await topupsPaidCents(row.id) });
}

/** Top-ups already paid (extras added after the booking was paid in full). */
export async function topupsPaidCents(bookingId: string): Promise<number> {
  const [sum] = await getDb()
    .select({ total: sql<number>`coalesce(sum(${bookingTopups.amountCents}), 0)::int` })
    .from(bookingTopups)
    .where(and(eq(bookingTopups.bookingId, bookingId), eq(bookingTopups.status, "paid")));
  return Number(sum?.total ?? 0);
}
