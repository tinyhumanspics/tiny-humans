/**
 * The To do list (owner, Dec 16). The finished photos go out 3 to 5 days after the family sends their picks; the
 * delivery to-do appears the moment the picks come in, and its "Add to calendar" puts the last day in the owner's
 * calendar. Fixed here: the owner gave the rule, there is no /admin setting for it.
 */
export const DELIVERY_DAYS = { from: 3, to: 5 } as const;

/** A shoot without a sneak peek stays on the list this many days (older shoots went out on Pixieset before Dec 12). */
export const SNEAK_PEEK_LOOKBACK_DAYS = 14;

/** Failed emails show this many days. */
export const EMAIL_PROBLEM_DAYS = 7;

/**
 * The owner's own to-dos with a day go in the Outlook calendar, like confirmed sessions (owner, Dec 16): at their time,
 * or 9:00 am without one, half an hour, marked free (they never take a booking time), with the alert at that time.
 */
export const OWN_TODO_EVENT = { defaultTime: "09:00", minutes: 30, alertMinutesBefore: 0 } as const;
