/** The owner dashboard (/admin): sessions coming up, then a month (or dates) of money, bookings, leads and changes. */
import type { WaiverKind } from "@/lib/waiver/text";
import type { BucketUnit, DashboardPeriod } from "./dashboard-period";

export interface DashboardSession {
  reference: string;
  /** Studio date (YYYY-MM-DD) and "HH:MM" times in the studio time zone. */
  date: string;
  start: string;
  end: string;
  parentName: string;
  bundleName: string;
  location: string;
  /** "pending" = the time is held while the family pays the deposit. */
  status: "pending" | "confirmed" | "rescheduled";
  /** For the Call / Text / Email buttons (owner, Nov 28: the same buttons as Leads). */
  phone: string;
  email: string;
  /** The signed photo release, if any ("✓ Signed waiver"); null shows "Waiver signature". */
  waiver: { id: string; kind: WaiverKind } | null;
}

/** One bar of the chart: a day, a week (from Monday) or a month of the period. */
export interface DashboardBucket {
  /** First studio date of the bar. */
  start: string;
  paidCents: number;
  bookedCents: number;
  bookings: number;
  leads: number;
  /** Shoots on the calendar that day, week or month (by the day of the session). */
  shoots: number;
}

export interface DashboardShare {
  label: string;
  bookings: number;
  revenueCents: number;
}

export interface DashboardTotals {
  /** Money that came in: card payments for sessions, deposits kept (bookings and due dates), photo extras. */
  paidCents: number;
  paid: { depositCents: number; sessionCents: number; extrasCents: number; extrasOrders: number };
  /** Sessions booked in the period that are still on, and their full price (bundle + extra babies + travel). */
  bookedCents: number;
  bookings: number;
  /** Families who sent a request (one each); how many of them booked; how many still wait for the owner. */
  leads: number;
  leadsBooked: number;
  leadsWaiting: number;
  /**
   * Shoots on the calendar in the period (by the day of the session, still on; owner, Nov 25: so coming months show
   * something), their full price, and what's still to collect from them (full price minus deposit and card payment).
   */
  shoots: number;
  shootsCents: number;
  toCollectCents: number;
  /**
   * Leads for the period (owner, Nov 25): families who asked for a day in it (a "Not born yet" family: its due date),
   * whenever they sent the request; how many booked; how many still wait for the owner.
   */
  leadsFor: number;
  leadsForBooked: number;
  leadsForWaiting: number;
}

/** The period's new leads by the month they asked for (YYYY-MM), soonest month first. */
export interface DashboardLeadMonth {
  month: string;
  leads: number;
  booked: number;
}

/** A family's email that didn't arrive (Resend: bounced, marked as spam, not sent, failed), for "who was it?" (owner, Nov 26). */
export interface DashboardEmailProblem {
  /** When Resend reported it (ISO). */
  at: string;
  kind: "bounced" | "complained" | "suppressed" | "failed";
  email: string;
  /** Their booking's name, else their request's first name; "Your studio inbox" for your own address; null if unknown. */
  name: string | null;
  /** Which email it was ("confirmation email"). */
  emailName: string;
  reference: string | null;
  /** Resend's short reason. */
  detail: string | null;
}

export interface Dashboard {
  today: string;
  /** Sessions from today through the next 6 days (not cancelled), soonest first. */
  upcoming: DashboardSession[];
  /** The dates the numbers below cover (owner, Nov 25: this month unless another is picked). */
  period: DashboardPeriod & { unit: BucketUnit };
  totals: DashboardTotals;
  leadMonths: DashboardLeadMonth[];
  /** The same numbers by day, week or month, oldest first. */
  buckets: DashboardBucket[];
  /** The period's bookings by bundle and by source, most first. */
  bundles: DashboardShare[];
  sources: DashboardShare[];
  /** In the period: cancelled sessions, time holds released because the deposit wasn't paid, reschedules. */
  changes: { cancelled: number; depositNotPaid: number; rescheduled: number };
  /** In the period: reminder/after-session emails sent or failed, delivery problems reported by Resend. */
  emails: { sent: number; failed: number; problems: number };
  /** The period's delivery problems, newest first (up to 20). */
  emailProblems: DashboardEmailProblem[];
}
