/** The review asks (owner, Dec 17: "push parents to leave a review"): the stars and when the one reminder goes out. */

/** 1 to 5: the stars a review ask shows. */
export const REVIEW_STARS = [1, 2, 3, 4, 5] as const;

/** The review form with a star already picked: the link a tapped star opens (the form reads `r`). */
export const reviewStarUrl = (url: string, stars: number) => `${url}${url.includes("?") ? "&" : "?"}r=${stars}`;

/** The star a review link picked (`r`, 1 to 5), or 0. */
export function pickedStars(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0;
}

/**
 * "A tiny favor?": 7 days after the gallery email. A family whose gallery email is older than 10 days is left alone, so
 * the first run doesn't write to every past family; the extra days cover a missed run or a failed send.
 */
export const REVIEW_REMINDER_DAYS = { from: 7, until: 10 } as const;
const DAY = 86_400_000;

/** Gallery emails sent in (`after`, `upTo`] get the reminder today. */
export const reviewReminderWindow = (now: Date) => ({
  after: new Date(now.getTime() - REVIEW_REMINDER_DAYS.until * DAY),
  upTo: new Date(now.getTime() - REVIEW_REMINDER_DAYS.from * DAY),
});
