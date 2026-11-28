/** A booking's shoot key ("b-TH-20261103-4821"): its folder is /admin/shoots/folder/<key>. */
export const bookingKeyOf = (reference: string) => `b-${reference}`;
export const BOOKING_KEY = /^b-(TH-\d{8}-\d{4})$/;
export const referenceOfKey = (key: string) => key.match(BOOKING_KEY)?.[1] ?? null;

/** The id of a shoot's section on its day sheet ("s-b-TH-…"), which the sheet's chips jump to. */
export const daySectionId = (key: string) => `s-${key.replace(/[^A-Za-z0-9_-]/g, "")}`;

/** A shoot day's sheet, opened at one shoot (owner, Nov 28: the dashboard's "Shoot day" button). */
export const daySheetHref = (date: string, key: string) => `/admin/shoots/${date}#${daySectionId(key)}`;
