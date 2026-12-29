import type { AppLocale } from "@/i18n/config";
import { localePath } from "@/i18n/path";

/**
 * The ages families choose from (owner, Dec 19: two weeks at a time while they're tiny). Stored as these English
 * labels; messages/ has the words in each language. Bookings from before keep what they chose ("2–6 weeks",
 * "6 weeks – 3 months"): emails still translate those (emails.*.ages), and their link asks for the age again.
 */
export const babyAgeOptions = [
  "Newborn (1–2 weeks)",
  "2–4 weeks",
  "4–6 weeks",
  "6–8 weeks",
  "2–3 months",
  "3–6 months",
  "6–12 months",
  "Not born yet",
] as const;

/** Renamed, same babies (owner, Dec 19: "1 to 2 weeks", not 0): a booking from before reads as the new name. */
const renamedAges: Readonly<Record<string, string>> = { "Newborn (0–2 weeks)": "Newborn (1–2 weeks)" };
/** A stored age as today's choice when only its name changed; any other age as stored. */
export const currentAge = (age: string) => renamedAges[age] ?? age;

/** Optional, per baby (owner, Oct 17: Boy or Girl only). Stored as these codes; the words live in messages/. */
export const babyGenders = ["boy", "girl"] as const;
export type BabyGender = (typeof babyGenders)[number];
export const isBabyGender = (value: unknown): value is BabyGender => babyGenders.some((gender) => gender === value);

/**
 * Who else is in the photos, on bundles that include the family (owner, Nov 10: Our Family Story, "up to 5 people",
 * counting the baby; each with their role, names optional; each person over that is an owner-priced add-on like an
 * extra baby). Stored as these codes; the words live in messages/ (owner side: lib/booking/family.ts).
 */
export const familyRoles = ["mom", "dad", "sister", "brother", "grandma", "grandpa", "aunt", "uncle", "cousin", "other"] as const;
export type FamilyRole = (typeof familyRoles)[number];
export const isFamilyRole = (value: unknown): value is FamilyRole => familyRoles.some((role) => role === value);
/** People a family bundle includes, babies counted (owner, Nov 10: "it does include the baby"). */
export const FAMILY_INCLUDED_PEOPLE = 5;
/** The most family members one booking can list (included + extra); the database allows positions 0–13. */
export const MAX_FAMILY_MEMBERS = 14;

/**
 * Trip days (owner, Nov 10; 70 miles from Nov 16): a session 70+ road miles from Miami Beach (Orlando is ~4 hours away)
 * takes the whole day. That day only families within `sameTripMiles` of it can book, a far family can't take a day
 * that already has sessions back home, and the next morning stays free until `nextDayUntil` (the drive back). Fixed
 * here for now: the owner asked for no /admin setting (Nov 16).
 */
export const tripDays = { tripMiles: 70, sameTripMiles: 30, nextDayUntil: "12:00" } as const;

/** /admin → Leads (owner, Nov 19): a confirmed or rescheduled session moves to "Past" this many days after its date. */
export const PAST_AFTER_DAYS = 10;

/**
 * A due date on the owner's calendar (owner, Dec 29): the whole day, with one alert (Outlook keeps one per event), this
 * many days before at this hour, so there's time to text the family.
 */
export const DUE_DATE_EVENT = { alertDaysBefore: 7, alertHour: 9 } as const;

/**
 * Fixed booking settings. The *changeable* rules (weekly hours, notice,
 * booking window, buffer, special dates, time blocks) are managed by the
 * owner in /admin > Availability and stored in Neon; the defaults below are
 * used until the owner saves their own.
 */
export const bookingRules = {
  /** The studio's time zone (IANA name). */
  timeZone: "America/New_York",
  /** The same zone as Microsoft Graph names it (Windows time zone ID). */
  graphTimeZone: "Eastern Standard Time",
  /** Start times are offered every N minutes from opening time. */
  slotIntervalMinutes: 60,
  /** Limits for the owner's settings. */
  limits: { maxNoticeDays: 60, maxWindowDays: 365, maxBufferMinutes: 240, maxRescheduleNoticeHours: 336 },
  /** Defaults (the site's original behaviour). */
  defaults: {
    weekly: [
      { weekday: 0, isOpen: false, start: "09:00", end: "18:00" },
      { weekday: 1, isOpen: true, start: "09:00", end: "18:00" },
      { weekday: 2, isOpen: true, start: "09:00", end: "18:00" },
      { weekday: 3, isOpen: true, start: "09:00", end: "18:00" },
      { weekday: 4, isOpen: true, start: "09:00", end: "18:00" },
      { weekday: 5, isOpen: true, start: "09:00", end: "18:00" },
      { weekday: 6, isOpen: true, start: "09:00", end: "18:00" },
    ],
    minimumNoticeDays: 1,
    bookingWindowDays: 90,
    /** Kept free before and after every session (travel/setup). */
    bufferMinutes: 45,
    /** Customers can reschedule online until this many hours before the session. */
    rescheduleNoticeHours: 48,
  },
};

/** Calendar UI settings. */
export const bookingSettings = {
  /** How far the calendar lets families page ahead (days without times show as faded). */
  maxDaysAhead: bookingRules.limits.maxWindowDays,
  /** The calendar opens on the current month. */
  minDaysAhead: 0,
  timeZone: bookingRules.timeZone,
};

/** Link to the booking calendar for a bundle (keeps the inspiration photo). */
export function scheduleHref(bundleId: string, inspirationId?: string | null, locale: AppLocale = "en"): string {
  const q = new URLSearchParams({ bundle: bundleId });
  if (inspirationId) q.set("inspiration", inspirationId);
  return `${localePath("/book", locale)}?${q.toString()}`;
}

/** Link back to the bundles page (keeps the inspiration photo). */
export function bundlesHref(inspirationId?: string | null, locale: AppLocale = "en"): string {
  const path = localePath("/bundles", locale);
  return inspirationId ? `${path}?inspiration=${encodeURIComponent(inspirationId)}` : path;
}

/** How a family reached the owner, for bookings the owner makes by hand (brief 03): /admin → "Book it for them". */
export const OWNER_SOURCES = { instagram_dm: "Instagram DM", facebook_dm: "Facebook DM", text: "Text", referral: "Referral", repeat: "Repeat client", other: "Other" } as const;
export type OwnerSource = keyof typeof OWNER_SOURCES;
export const isOwnerSource = (v: unknown): v is OwnerSource => typeof v === "string" && Object.hasOwn(OWNER_SOURCES, v);
