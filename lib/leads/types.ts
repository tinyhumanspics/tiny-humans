import type { WaiverSummary } from "@/lib/waiver/types";
import type { WaiverKind } from "@/lib/waiver/text";
import type { AddonLine, BookingBaby } from "@/lib/booking/extra-babies";
import type { FamilyMember } from "@/lib/booking/family";
import type { LeadExtrasOrder } from "@/lib/photo-extras/types";
import type { LookOffer } from "@/lib/booking/extras-lines";
import type { LookId } from "@/config/props";
import type { AppLocale } from "@/i18n/config";

/** A booking as shown in /admin > Leads (no raw technical ids). */
export type LeadStatus = "pending" | "confirmed" | "rescheduled" | "cancelled";

/** The deposit paid while booking (see lib/db/schema.ts → booking_deposits). */
export interface LeadDeposit {
  amountCents: number;
  status: "pending" | "paid" | "refunded" | "expired" | "unpaid";
  paidAt: string | null;
  refundedAt: string | null;
  /** An automatic refund that failed (refund it by hand). */
  refundError: string | null;
  /** While pending: when the Stripe page expires and the time is released. */
  holdUntil: string | null;
  /** Less than the booking's notice before the session (deposits are normally kept when cancelling now). */
  late: boolean;
  /** The "Your date isn't confirmed yet" email (expired deposits). */
  abandonedEmail: SentEmail | null;
  /** While the time is held: the family's deposit page (email or text it from /admin). */
  link: string | null;
  /** The last "Finish booking" email sent from /admin (the deposit reminder), and how many were sent. */
  linkEmail: SentEmail | null;
  reminders: number;
}

export interface EmailStatus {
  sent: boolean;
  at: string | null;
  error: string | null;
}

/** One email to the family and what Resend said about it. */
export interface LeadEmail {
  /** "confirmation email", "3-day reminder", … */
  name: string;
  subject: string | null;
  to: string;
  /** "sent": Resend took it; "failed": not sent (`error`). */
  status: "sent" | "failed";
  error: string | null;
  at: string;
  /** It reached their inbox (Resend's webhook). */
  deliveredAt: string | null;
  problem: { kind: "bounced" | "complained" | "suppressed" | "failed"; detail: string | null; at: string | null } | null;
  /** Logged since delivery tracking began (Nov 20); older ones were copied from earlier records. */
  tracked: boolean;
}

export interface SentEmail {
  status: "sending" | "sent" | "failed";
  at: string | null;
  error: string | null;
}

/** After the session: what the owner has sent, what the family paid, and their review. */
export interface AfterSessionStatus {
  /** Not cancelled, so the after-session emails can be sent (also before the session: /admin asks to confirm). */
  canSend: boolean;
  /** The session has started / ended (now vs. the booked times). */
  started: boolean;
  ended: boolean;
  /** The sneak peek email (thank-you + Pixieset gallery to choose favorites). */
  sessionDone: SentEmail | null;
  /** Favorites they can choose: the bundle's edited photos when they booked (e.g. "20"). */
  favorites: string | null;
  gallery: SentEmail | null;
  payment: {
    /** Still owed: bundle + add-ons + travel fee − a paid deposit. */
    amountCents: number;
    /** What the payment link charges next: an unpaid deposit first (before the session), then the rest. */
    next: { kind: "deposit" | "balance"; amountCents: number };
    status: "unpaid" | "open" | "paid";
    paidAt: string | null;
    /** Extras added after it was paid in full (owner, Dec 15): still owed (the link charges just these) and paid. */
    extrasOwedCents: number;
    extrasPaidCents: number;
    /** The booking's payment link (never expires; null if cancelled or nothing to pay). */
    link: string | null;
    /** Last "Email the link". */
    linkEmail: SentEmail | null;
  };
  /**
   * `ownerOkAt`: they left the box empty and told the owner it's OK (owner, Dec 27). `askOk`: while it's private, the
   * text that asks them, in their language.
   */
  review: { rating: number; body: string; displayName: string; consentPublic: boolean; ownerOkAt: string | null; askOk: string | null; approved: boolean; at: string } | null;
  /**
   * "Text review link" (owner, Dec 17): after the session, until they leave a review. Their review form and the text
   * that opens in Messages, in the family's language.
   */
  /** `withGallery`: "Text gallery and review", once their gallery is delivered on the site and still open (owner, Dec 19). */
  reviewAsk: { url: string; sms: string; withGallery: string | null } | null;
  /** The one "A tiny favor?" email, a week after the gallery email. */
  reviewReminder: SentEmail | null;
}

export interface Lead {
  reference: string;
  status: LeadStatus;
  parentName: string;
  email: string;
  phone: string;
  /** The language they booked in: their emails and gallery (undefined in mock mode). */
  locale?: AppLocale;
  /** Other active bookings with the same normalized parent contact details. */
  duplicate?: { emailReferences: string[]; phoneReferences: string[] };
  babyName: string | null;
  babyAge: string;
  babies?: BookingBaby[];
  /** Who else is in the photos (bundles that include the family). */
  family?: FamilyMember[];
  /** A session with a tiny movie (owner, Nov 28), from the family's link: "The Morales Family · 6 people · Parents, Siblings". */
  party?: string | null;
  bundleId: string;
  bundleName: string;
  /** Price snapshot from booking time (never recalculated). */
  pricing: { regularCents: number; offerCents: number | null; offerLabel: string | null; discountCode: string | null; discountCents: number; finalCents: number; addons: AddonLine[]; addonsCents: number; totalCents: number; pricingType: "regular" | "offer" | "discount" };
  /** The discount code's campaign category today ("Thanksgiving offer"…), owner-only; null = no code or no category. */
  codeCategory: string | null;
  sessionDate: string;
  /** "HH:MM" local */
  start: string;
  end: string;
  locationType: string;
  address: string;
  /** Gate code, parking, concierge (from the booking form). */
  access?: string | null;
  /** Backdrop picks (ids) and where they came from ("booking" form, the "family" backdrop page, or "admin": picked in Leads). */
  backdrops?: { picks: string[]; props: string[]; source: string; at: string } | null;
  /** How many backdrops the bundle gets (its setups); 0 = a bundle without backdrops. */
  backdropsAllowed?: number;
  /** How many props the bundle gets for its looks after Cozy Wrap (owner, Dec 15); 0 or left out = none. */
  propsAllowed?: number;
  /**
   * Extra looks and photos added after booking (owner, Dec 15): what's on it, and the prices the owner adds more at
   * (offer null = the bundle has no extra looks; photoCents null = no price per extra photo set in Pricing).
   */
  /** choices: the looks he can tap (config/props lookChoices): the props, all four on Tiny Life at Home, none on Little Moments. */
  lookExtras?: {
    offer: LookOffer | null;
    choices: LookId[];
    looks: number;
    looksCents: number;
    photos: number;
    photoCents: number | null;
    /** Candid photos (the Tiny Life add-on, owner Dec 16): on the booking or offered with its bundle; null = neither. */
    candid: { on: boolean; priceCents: number; photos: number; minutes: number } | null;
  };
  /** Travel fee charged on top of the bundle and the estimated miles (feeCents null = fees were off). */
  travel?: { feeCents: number | null; miles: number | null };
  notes: string | null;
  inspirationPhotoId: string | null;
  calendarLinked: boolean;
  internalNotification: EmailStatus;
  /** Oldest first. Empty if never rescheduled. */
  history: { oldDate: string; oldStart: string; newDate: string; newStart: string; newEnd: string; by: "customer" | "admin"; at: string }[];
  /** Every email sent to the family (booking, its request, its due-date reservation), newest first (owner, Nov 20). */
  sentEmails: LeadEmail[];
  /** The client gallery (brief 09): its step and when the picks came in; null = no gallery yet; undefined in mock mode. */
  gallery?: { stage: "new" | "peek" | "editing" | "final" | "closed"; picksAt: string | null } | null;
  /** Who edits their photos (owner, Dec 18); mine = the person signed in. Null = the owner; undefined in mock mode. */
  editor?: { id: string; name: string; mine?: boolean } | null;
  /** Photo extras after the session (owner, Nov 20); undefined in mock mode. */
  extras?: {
    /** The family's extras page (null for cancelled or unconfirmed bookings). */
    link: string | null;
    /** Its last open day (YYYY-MM-DD); before today = closed until the link is emailed again. Null = extras off. */
    openUntil?: string | null;
    orders: LeadExtrasOrder[];
    /** Paid for extras, all orders. */
    paidCents: number;
    /** The booked total (bundle + add-ons + travel) and what the session got paid (deposit + payment). */
    sessionTotalCents: number;
    sessionPaidCents: number;
  };
  /** After-session emails, payment and review (server mode only). */
  after?: AfterSessionStatus;
  /** The deposit (null: booked without one; undefined in mock mode). */
  deposit?: LeadDeposit | null;
  /** Emails Resend reported as not delivered (bounced, marked as spam, blocked, failed), newest first. */
  emailProblems?: { kind: "bounced" | "complained" | "suppressed" | "failed"; at: string; email: string; detail: string | null }[];
  /** Optional permissions from the booking form, with when each was given (server mode only). */
  consents?: { sms: boolean; smsAt: string | null; photos: boolean; photosAt: string | null };
  /** The photo and video release signed on the iPad (latest active one, else the latest taken back); null = none. */
  waiver?: WaiverSummary | null;
  /** The link to sign the current release at home, while the active one is an older version (owner, Nov 29). */
  waiverResignUrl?: string | null;
  /** The release this booking gets: "family" for Our Family Story (owner, Nov 11), else "baby". */
  waiverKind?: WaiverKind;
  cancellation: { reason: string | null; at: string | null; by: "customer" | "admin" | null; internal: EmailStatus } | null;
  /** Where the family came from (first touch). null for bookings made before source tracking. */
  /** Booked by the owner for the family (/admin → Quotes / Booking), not online. */
  bookedByOwner?: boolean;
  source: { label: string; campaign: string | null; medium: string | null; content: string | null; term: string | null; landingPath: string | null; referrer: string | null; metaClick: boolean; at: string | null } | null;
  /** When the owner marked it "Completed" (it shows under Completed, not under its status); null = not marked. */
  completedAt?: string | null;
  /** A test family the owner made in Settings to try the client gallery (owner, Dec 4). */
  test?: boolean;
  createdAt: string;
}

/**
 * "Editing" (owner, Dec 18): families given to someone to edit, until their photos are delivered; for that person,
 * only theirs ("To edit").
 * The Leads sections: every active lead, one status, the owner's "Completed", "Not paid" (families whose time is held
 * while they pay the deposit; owner, Dec 13), or "Past" (confirmed or rescheduled sessions PAST_AFTER_DAYS after their date; owner,
 * Nov 19). "Confirmed" lists and counts the rescheduled sessions too; "Rescheduled" is only those (owner, Dec 12).
 */
export type LeadFilter = "all" | LeadStatus | "completed" | "not_paid" | "past" | "editing";

export interface LeadList {
  leads: Lead[];
  /** Counts across ALL leads (not just this page); editing: for the person signed in, only theirs (missing = 0). */
  counts: Record<Exclude<LeadFilter, "editing">, number> & { editing?: number };
  total: number;
  /** Dashboard money numbers ("all" list only; null if the payments table isn't there). */
  money?: { unpaidCount: number } | null;
}
