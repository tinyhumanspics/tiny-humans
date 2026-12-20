/** How long a delivered gallery stays open (brief 09) and when the "closes in 7 days" email goes out. No server imports. */

/** The gallery stays open this long after the first delivery (owner, Dec 19: 30 days, was 90; 0079 moved open ones). */
export const OPEN_DAYS = 30;
/** "Your gallery closes in 7 days": sent once, this long before it closes. */
export const REMIND_DAYS = 7;
const DAY_MS = 86_400_000;

export const closesAtFor = (deliveredAt: Date) => new Date(deliveredAt.getTime() + OPEN_DAYS * DAY_MS);
/** The moment from which the reminder is due for a gallery closing at `closesAt`. */
export const remindFrom = (now: Date) => new Date(now.getTime() + REMIND_DAYS * DAY_MS);

/**
 * Closed: day 30 after delivery has passed (the daily check also marks it "closed"). No photos, downloads or changes
 * after that, on the family's page and on the family link.
 */
export const isClosed = (g: { stage: string; closesAt: Date | null }, now = new Date()) => g.stage === "closed" || (g.stage === "final" && g.closesAt != null && g.closesAt <= now);

/** "Open 30 more days" (owner, Dec 4: just in case a family asks for more time). */
export const MORE_DAYS = 30;
/** The new closing date: 30 days from today if it already closed, else 30 days after the current closing date. */
export const closesAtAfterMore = (closesAt: Date | null, now: Date) => new Date(Math.max(closesAt?.getTime() ?? 0, now.getTime()) + MORE_DAYS * DAY_MS);
