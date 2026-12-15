import type { BookingResult } from "@/lib/booking/types";
import type { LookOffer } from "@/lib/booking/extras-lines";

/** The owner's deposits (/admin → Pricing & Promotions → Deposits): on/off + one amount per bundle. */
export interface DepositSettings {
  enabled: boolean;
  /** Bundle id → deposit (cents). A bundle without one uses DEFAULT_DEPOSIT_CENTS. */
  amounts: Record<string, number>;
  /** When the switch was last saved (ISO), for the Terms' "last updated" date. */
  updatedAt?: string;
}

/** A bundle's deposit until the owner sets its own. */
export const DEFAULT_DEPOSIT_CENTS = 5000;

/** Leads → Cancelled → "Hold again" on a time already released holds it this long (Stripe's minimum page life). */
export const DEPOSIT_HOLD_MINUTES = 30;

/** A booking the owner made for a family (/admin → Quotes / Booking, owner Nov 12) holds its time this long for them. */
export const OWNER_HOLD_HOURS = 48;

/** Bookings the owner makes carry this request id prefix (set on the server; the family's link shows its two steps). */
export const OWNER_REQUEST_PREFIX = "owner-";
export const isOwnerBooked = (row: { requestId: string | null }) => Boolean(row.requestId?.startsWith(OWNER_REQUEST_PREFIX));

/**
 * When a payment page opened from a family's link closes: at the hold's end, but Stripe pages live 30 minutes to 24
 * hours, so within that (a minute of slack each side). Returns the page's end and the hold's end (pushed to the page's
 * end when the hold had less than 31 minutes left, so the page never outlives the hold).
 */
export function payPageWindow(holdUntil: Date, now = new Date()): { expiresAt: Date; holdUntil: Date } {
  const min = now.getTime() + 31 * 60_000;
  const max = now.getTime() + (24 * 60 - 1) * 60_000;
  const expiresAt = new Date(Math.min(Math.max(holdUntil.getTime(), min), max));
  return { expiresAt, holdUntil: expiresAt.getTime() > holdUntil.getTime() ? expiresAt : holdUntil };
}

export const depositAmountFor = (bundleId: string, s: Pick<DepositSettings, "amounts"> | null | undefined) => s?.amounts[bundleId] ?? DEFAULT_DEPOSIT_CENTS;

/** What a new booking pays while booking: its bundle's deposit, never more than its total. 0 = none (off, or a $0 booking). */
export const depositCentsFor = (totalCents: number, bundleId: string, s: DepositSettings | null | undefined) =>
  s?.enabled ? Math.max(0, Math.min(depositAmountFor(bundleId, s), totalCents)) : 0;

/**
 * How the website talks about deposits: the amount when every bookable bundle has the same one, else "from" the
 * smallest (`varies`). Null = off (or no bundles).
 */
export function depositLabel(s: DepositSettings | null | undefined, bundleIds: string[]): { cents: number; varies: boolean } | null {
  if (!s?.enabled || !bundleIds.length) return null;
  const amounts = bundleIds.map((id) => depositAmountFor(id, s));
  const cents = Math.min(...amounts);
  return { cents, varies: amounts.some((a) => a !== cents) };
}

/** See lib/db/schema.ts → booking_deposits. */
export type DepositStatus = "pending" | "paid" | "refunded" | "expired" | "unpaid";

/** A booking's deposit as the family's pages and emails show it. */
export interface BookingDepositInfo {
  amountCents: number;
  /** "paid", or "unpaid" when Stripe was down while booking (the studio sends a link). */
  status: "paid" | "unpaid";
}

/** GET /api/booking/deposit?bundle=…: what the booking form tells the family before they book. */
export interface DepositOffer {
  /** The bundle's deposit today (null = no deposit). The form shows min(this, total). */
  amountCents: number | null;
  /** Online cancel notice (hours): cancelling earlier refunds the deposit. */
  noticeHours: number;
}

/**
 * What a family adds on their link once the deposit is paid (decision #22: the $50 first, these right after, on the
 * same page): their home, each baby's age (and, optional, name and boy or girl), their backdrops.
 */
export interface LinkDetails {
  /** Their first name. */
  name: string;
  /** How many backdrops the bundle allows + what's picked; the props for the looks after Cozy Wrap the same way (owner, Dec 15). */
  backdrops: { allowed: number; picks: string[]; propsAllowed: number; props: string[]; extraLook: LookOffer | null };
  /** Their home as saved (the ZIP comes from the request). */
  home: LinkHome;
  /** One per baby; empty = nothing to ask. */
  babies: LinkBaby[];
  /**
   * A session with a tiny movie (Tiny Life at Home; the add-on on a newborn bundle, part 2): the family name for the
   * movie, how many people (baby counted) and, optional, who's joining (owner, Nov 28: no names, less to fill; we ask
   * their names at the session). Over `included` people, each one is `extraCents` (up to `maxExtra` more).
   */
  film?: { familyName: string; people: number; groups: JoiningGroup[]; included: number; extraCents: number; maxExtra: number } | null;
  /** Tiny Life at Home itself: no baby name or boy/girl, its own intro (owner, Nov 28). */
  lifestyle?: boolean;
}

/** Who's joining baby, as one tap each (optional). */
export const JOINING_GROUPS = ["parents", "siblings", "grandparents", "other"] as const;
export type JoiningGroup = (typeof JOINING_GROUPS)[number];
export const isJoiningGroup = (g: unknown): g is JoiningGroup => JOINING_GROUPS.includes(g as JoiningGroup);

/** GET /api/booking/deposit/status: the booking page after Stripe. */
export type DepositReturnState =
  /** `link`: a booking the owner made for them, before its session: the page asks for their home, ages and backdrops. */
  | { state: "confirmed"; booking: BookingResult; link?: LinkDetails }
  /** Paid; the calendar event and emails are still being done (or retried). */
  | { state: "confirming" }
  /** Not paid yet; the time is held until `holdUntil`. The page shows the session, its total and the Pay button. */
  | {
      state: "waiting";
      amountCents: number;
      holdUntil: string | null;
      date: string;
      start: string;
      end: string;
      bundleName: string;
      payUrl: string | null;
      /** Their first name. */
      name: string;
      /** Bundle + extra babies + travel (cents). */
      totalCents: number;
      /** Cancelling at least this many hours before refunds the deposit. */
      noticeHours: number;
    }
  /** Never paid: the time was released. */
  | { state: "expired"; date: string; start: string; bundleName: string }
  | { state: "invalid" };

/** A baby on the deposit link: the name and boy or girl ("" = not said), and the age (required, owner Nov 20). */
export interface LinkBaby {
  name: string;
  gender: "boy" | "girl" | "";
  /** One of babyAgeOptions; "" until the family says (required before paying, owner Nov 20). */
  age: string;
}

/** A family's home on their deposit link: street (with apt or unit), city, the request's ZIP, gate / parking notes. */
export interface LinkHome {
  street: string;
  city: string;
  zip: string;
  accessNotes: string;
}
