/**
 * The To do list (owner, Dec 16). Families hear "3 to 5 days", but the owner's to-do has one date: the 5th day after the
 * family sends their picks. The delivery to-do appears the moment the picks come in, and "Add to calendar" puts that day
 * in the owner's calendar. Fixed here: the owner gave the rule, there is no /admin setting for it.
 */
export const DELIVERY_DAY = 5;

/** A shoot without a sneak peek stays on the list this many days (older shoots went out on Pixieset before Dec 12). */
export const SNEAK_PEEK_LOOKBACK_DAYS = 14;

/** Emails that didn't arrive show in To do's message this many days. */
export const EMAIL_PROBLEM_DAYS = 7;

/** The Done tab shows what was finished this many days back, today included (owner, Dec 16). */
export const DONE_DAYS = 7;

/**
 * The owner's own to-dos with a day go in the Outlook calendar, like confirmed sessions (owner, Dec 16): at their time,
 * or 9:00 am without one, half an hour, marked free (they never take a booking time), with the alert at that time.
 */
export const OWN_TODO_EVENT = { defaultTime: "09:00", minutes: 30, alertMinutesBefore: 0 } as const;
