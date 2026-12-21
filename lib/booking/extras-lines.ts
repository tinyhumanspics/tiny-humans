import { lookChoices, maxProps, propsAllowed } from "@/config/props";
import type { Bundle } from "@/lib/pricing/types";
import { BW_PHOTO_KIND, EXTRA_LOOK_KIND, EXTRA_PHOTO_KIND, type AddonLine } from "./extra-babies";

/**
 * Extras added after booking (owner, Dec 15): extra looks (props past the included ones, $75 with 5 more photos on
 * Our Little Story and Our Family Story; any of the four looks on Tiny Life at Home, added by the owner) and the edited photos the owner adds in Leads at the gallery's price per
 * extra photo. They are add-on lines like twins, so the pay link charges them. Pure: unit tested.
 */

/** What a booking's bundle offers for extra looks; null when its looks have no props or the owner turned it off. */
export interface LookOffer {
  priceCents: number;
  /** Edited photos each extra look adds. */
  photos: number;
  /** How many extra looks fit: the looks not already included. */
  max: number;
}

/** A bundle's extra-look offer for a booking with `setups` backdrops (setupsOf): none with one look (Little Moments). */
export function lookOfferOf(bundle: Pick<Bundle, "extraLook"> | undefined, setups: number): LookOffer | null {
  const x = bundle?.extraLook;
  const choices = lookChoices(setups).length;
  if (!x?.active || !choices) return null;
  return { priceCents: Math.round(x.price * 100), photos: x.extraPhotos, max: Math.max(0, choices - propsAllowed(setups)) };
}

/** A booking's extra-look and added-photo lines, if any. */
export function extrasIn(lines: AddonLine[]): { look?: AddonLine; photo?: AddonLine } {
  return { look: lines.find((l) => l.kind === EXTRA_LOOK_KIND), photo: lines.find((l) => l.kind === EXTRA_PHOTO_KIND) };
}

export function extraLookLine(count: number, unitCents: number, photosEach: number): AddonLine | null {
  if (count <= 0) return null;
  return { kind: EXTRA_LOOK_KIND, name: count === 1 ? "Extra look" : "Extra looks", quantity: count, unitPriceCents: unitCents, totalCents: count * unitCents, extraMinutes: 0, extraPhotos: count * photosEach };
}

export function extraPhotoLine(count: number, unitCents: number): AddonLine | null {
  if (count <= 0) return null;
  return { kind: EXTRA_PHOTO_KIND, name: count === 1 ? "Extra photo" : "Extra photos", quantity: count, unitPriceCents: unitCents, totalCents: count * unitCents, extraMinutes: 0, extraPhotos: count };
}

/** Black and white picks past the free ones (owner, Dec 20): `count` of them at `unitCents` each. */
export function bwPhotoLine(count: number, unitCents: number): AddonLine | null {
  if (count <= 0) return null;
  return { kind: BW_PHOTO_KIND, name: count === 1 ? "Black and white photo" : "Black and white photos", quantity: count, unitPriceCents: unitCents, totalCents: count * unitCents, extraMinutes: 0, extraPhotos: 0 };
}

/** A photos label moved by `delta` ("20 edited digital photos" + 3 = "23 edited digital photos"), never below 0. */
export function shiftPhotos(label: string | null | undefined, delta: number): string {
  const text = label?.trim() ?? "";
  if (!text || delta === 0) return text;
  return text.replace(/\d+/g, (n) => String(Math.max(0, Number(n) + delta)));
}

/** The add-ons on a Stripe page, by kind ({ extra_look: 1, extra_photo: 2 }): what that payment covers. */
export const addonCounts = (lines: AddonLine[]): Record<string, number> => Object.fromEntries(lines.map((l) => [l.kind, l.quantity]));

/**
 * The extras page after a full payment, one line per add-on (owner, Dec 15: the receipt says what they paid for): each
 * add-on's count past what the first payment and the paid extras pages covered, at its own price. Null when that
 * doesn't add up to what's owed; the page then has one "Added to your session" line.
 */
export function topupLines(lines: AddonLine[], first: Record<string, number> | null, paidTopups: (Record<string, number> | null)[], owedCents: number): AddonLine[] | null {
  if (paidTopups.some((t) => t === null)) return null;
  // a payment from before its add-ons were kept covered every add-on but the ones added after booking
  const covered: Record<string, number> = { ...(first ?? addonCounts(lines.filter((l) => l.kind !== EXTRA_LOOK_KIND && l.kind !== EXTRA_PHOTO_KIND && l.kind !== BW_PHOTO_KIND))) };
  for (const t of paidTopups) for (const [kind, n] of Object.entries(t ?? {})) covered[kind] = (covered[kind] ?? 0) + n;
  const owed = lines.flatMap((l) => {
    const n = l.quantity - (covered[l.kind] ?? 0);
    return n > 0 ? [{ ...l, quantity: n, totalCents: n * l.unitPriceCents, extraPhotos: Math.round((l.extraPhotos / l.quantity) * n) }] : [];
  });
  return owed.length && owed.reduce((sum, l) => sum + l.totalCents, 0) === owedCents ? owed : null;
}

/** What's still owed after the booking was paid in full: extras added since, less the top-ups already paid. */
export function topupOwedCents(o: { dueCents: number; paidCents: number; topupsPaidCents: number }): number {
  return Math.max(0, o.dueCents - o.paidCents - o.topupsPaidCents);
}

/**
 * Checks the props a family sends against what they may have: every prop while extra looks are offered, else the
 * included ones (or the extras already on the booking, which they can swap but, once paid, not add or drop).
 */
export function checkFamilyProps(o: { count: number; saved: number; included: number; offer: LookOffer | null; paid: boolean }): string | null {
  const most = o.offer ? maxProps(o.included, true) : Math.max(o.included, o.saved);
  if (o.count > most) return `Pick up to ${most}.`;
  if (o.paid && o.saved > o.included && o.count !== o.saved) return "Your extra looks are already paid. Text us to change them.";
  return null;
}
