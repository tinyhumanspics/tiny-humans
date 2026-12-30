/**
 * How many sneak peek photos a family can choose (owner, Dec 3): the owner's number on their card ("Photos they can
 * choose"; their bundle's photo count until the owner types another), plus every extra photo they bought. The full
 * gallery means nothing to choose (the owner edits every photo). Pure: unit tested.
 */
export interface PickLimit {
  /** The owner's number, or the bundle's photos when the owner didn't type one. */
  base: number;
  /** Extra edited photos bought (paid photo extras). */
  extras: number;
  /** base + extras. */
  total: number;
  /** The full gallery was bought: no choosing. */
  full: boolean;
}

/** The bundle's photo count from its label ("20", "20–25": the highest). */
export function bundlePhotos(label: string | null | undefined): number | null {
  const nums = (label ?? "").match(/\d+/g)?.map(Number).filter((n) => n > 0) ?? [];
  return nums.length ? Math.max(...nums) : null;
}

/** When neither the owner nor the bundle says a number. */
export const FALLBACK_PICKS = 20;

export function pickLimit(o: { ownerNumber: number | null; bundleLabel: string | null | undefined; extrasBought: number; fullBought: boolean }): PickLimit {
  const base = o.ownerNumber ?? bundlePhotos(o.bundleLabel) ?? FALLBACK_PICKS;
  const extras = Math.max(0, o.extrasBought);
  return { base, extras, total: base + extras, full: o.fullBought };
}

/**
 * Which picks are the extra photos they bought (owner, Dec 13: "you tell us which ones they bought"): the last ones
 * they chose, once they went past the number that comes with their bundle (or the owner's number). `picks`: every pick,
 * in the order chosen.
 */
export function extraPicks<T>(limit: PickLimit, picks: T[]): T[] {
  const n = limit.full ? 0 : Math.min(limit.extras, picks.length - limit.base);
  return n > 0 ? picks.slice(-n) : [];
}

/**
 * "Reopen sneak peek" on a delivered gallery (owner, Dec 18: "put a certain amount for them to choose"): the owner's
 * number that leaves exactly `count` more to choose on top of the `sent` picks (extras they bought stay on top of it).
 * Null when that number can't be one (1 to 500).
 */
export function numberForMore(limit: PickLimit, sent: number, count: number): number | null {
  const n = sent + count - limit.extras;
  return Number.isInteger(n) && count >= 1 && n >= 1 && n <= 500 ? n : null;
}

/** Extra photos bought after the picks were sent: how many more they can choose now (0 = nothing to do). */
export function stillToChoose(limit: PickLimit, chosen: number): number {
  return limit.full ? 0 : Math.max(0, limit.total - chosen);
}

/**
 * Can they choose right now? The sneak peek step, or more photos to choose after sending (extras they bought, or the
 * owner raised the number). Only sent picks count then: one chosen but not sent yet can still be swapped or sent. Not
 * when they chose on Pixieset (finalOnly).
 */
export function canChoose(g: { stage: string; finalOnly: boolean }, limit: PickLimit, picks: { sentAt: Date | null }[]): boolean {
  if (g.finalOnly || limit.full) return false;
  return g.stage === "peek" || ((g.stage === "editing" || g.stage === "final") && stillToChoose(limit, picks.filter((p) => p.sentAt).length) > 0);
}

/** Black and white picks (owner, Dec 20): how many come free, and the price of each one after that. */
export interface BwTerms {
  free: number;
  priceCents: number;
}

/** Finished photos their picks make: each one in color, and the black and white ones in black and white too (owner, Dec 27). */
export const finishedFor = (picks: { bw?: boolean }[]): number => picks.length + picks.filter((p) => p.bw).length;

/** The same for the owner to read (owner, Dec 29), so a black and white one doesn't look like a paid extra: "9 (8 picks + 1 in black and white)". */
export const finishedText = (picks: number, bw: number): string => (bw ? `${picks + bw} (${picks} ${picks === 1 ? "pick" : "picks"} + ${bw} in black and white)` : String(picks));

/** `count` black and white picks: how many are past the free ones, and what they add to the balance. */
export function bwCharge(count: number, t: BwTerms): { extra: number; cents: number } {
  const extra = Math.max(0, count - Math.max(0, t.free));
  return { extra, cents: extra * t.priceCents };
}

/**
 * Did they choose again after "Reopen sneak peek" (owner, Dec 14)? Reopening clears when each pick was sent, so then every
 * sent pick is newer than the first time they sent them (`firstSentAt`). Extras sent later keep the older ones' dates.
 */
export function choseAgain(firstSentAt: Date | null, sentAt: Date[]): boolean {
  return firstSentAt != null && sentAt.length > 0 && sentAt.every((d) => d > firstSentAt);
}

/**
 * After delivery: extra picks sent since the gallery was delivered or the owner last said "your extra photos are
 * ready" (the family sees "being edited, here within N hours" until then). None before delivery: those are their
 * normal picks (owner, Dec 29: his preview called all 8 of them extra).
 */
export function pendingExtras(picks: { sentAt: Date | null }[], g: { deliveredAt: Date | null; extrasReadyAt: Date | null }): number {
  if (!g.deliveredAt) return 0;
  const since = Math.max(g.deliveredAt.getTime(), g.extrasReadyAt?.getTime() ?? 0);
  return picks.filter((p) => p.sentAt && p.sentAt.getTime() > since).length;
}
