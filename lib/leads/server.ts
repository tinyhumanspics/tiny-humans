import "server-only";
import { partyLine } from "@/lib/booking/party";
import { isOwnerBooked } from "@/lib/deposit/types";
import { and, count, desc, eq, gte, inArray, lt, lte, ne, notInArray, sql } from "drizzle-orm";
import { PAST_AFTER_DAYS, bookingRules } from "@/config/booking";
import { addDaysKey, todayInZone } from "@/lib/booking/timezone";
import { getDb, isMissingTable } from "@/lib/db/client";
import { adminPeople, bookingCompletions, bookingConsents, bookingEditors, bookingDeposits, bookingEmails, bookingPayments, bookingRequests, bookingTopups, bookings, dueDateReservations, galleries, reviews, type Booking, type BookingAccess, type BookingBackdrops, type BookingConsent, type BookingDeposit, type BookingEmail, type BookingPayment, type BookingTerm, type EmailEvent, type Review, type SentEmailRow } from "@/lib/db/schema";
import { emailEventsFor, emailNameOf, problemsOf, type EmailProblem } from "@/lib/email/delivery";
import { sentEmailsFor } from "@/lib/email/sent-log";
import { extrasForBookings, extrasOpenUntil, getExtrasSettings } from "@/lib/photo-extras/server";
import type { LeadExtrasOrder } from "@/lib/photo-extras/types";
import { photosLabelOf, termsFor } from "@/lib/booking/terms";
import { accessFor } from "@/lib/booking/access";
import { backdropsFor } from "@/lib/booking/backdrops";
import { setupsOf } from "@/config/backdrops";
import { lookChoices, propsAllowed } from "@/config/props";
import { amountDueCents, nextCharge } from "@/lib/booking/after-session";
import { depositPaidCents, depositsFor, heldForDeposit } from "@/lib/deposit/server";
import { depositPageUrl } from "@/lib/deposit/flow";
import { getNoticeHoursSetting } from "@/lib/availability/server";
import { historyFor, localDate } from "@/lib/booking/reschedule";
import { snapshotOf } from "@/lib/booking/details";
import type { AfterSessionStatus, Lead, LeadDeposit, LeadEmail, LeadFilter, LeadList, LeadStatus, SentEmail } from "./types";
import { sourceLabel } from "@/lib/tracking/attribution";
import { OWNER_SOURCES, isOwnerSource } from "@/config/booking";
import { log } from "@/lib/log";
import { bookingPayUrl, extrasUrl, reviewLinkPath, waiverResignUrl } from "@/lib/payments/link";
import { site } from "@/config/site";
import { emailMessages, fill } from "@/lib/email/messages";
import { galleryAndReviewText } from "@/lib/gallery/link-text";
import { REVIEW_REMINDER_KIND } from "@/lib/reviews/reminder";
import { isOutdatedRelease } from "@/lib/waiver/text";
import { BookingError } from "@/lib/booking/errors";
import { duplicateBookingsFor } from "./duplicates";
import { addonsFor, babiesFor, familyFor } from "@/lib/booking/addons";
import { asksFamily, type FamilyMember } from "@/lib/booking/family";
import { waiversForBookings } from "@/lib/waiver/server";
import { categoriesForCodes, getCatalog } from "@/lib/pricing/server";
import type { WaiverSummary } from "@/lib/waiver/types";
import { FILM_KIND, filmLine, type AddonLine, type BookingBaby } from "@/lib/booking/extra-babies";
import { extrasIn, lookOfferOf, topupOwedCents } from "@/lib/booking/extras-lines";
import type { Bundle } from "@/lib/pricing/types";

const time = (d: Date, tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

type HistoryRow = Awaited<ReturnType<typeof historyFor>>[number];


/** Their client gallery, for the card: its step and whether it's delivered and still open. */
type GalleryFacts = { stage: string; picksSentAt: Date | null; deliveredAt: Date | null; closesAt: Date | null };

interface Extras {
  emails: BookingEmail[];
  payments: BookingPayment[];
  reviews: Review[];
  consents: BookingConsent[];
  terms: BookingTerm[];
  access: BookingAccess[];
  backdrops: BookingBackdrops[];
  deposits: BookingDeposit[];
  /** Delivery problems Resend reported for these families' addresses. */
  emailEvents: EmailEvent[];
  babies: Map<string, BookingBaby[]>;
  family: Map<string, FamilyMember[]>;
  addons: Map<string, AddonLine[]>;
  /** Photo and video releases (best effort: none before migration 0023). */
  waivers: Map<string, WaiverSummary>;
  /** Today's cancel/reschedule notice (bookings without their own terms). */
  noticeHours: number;
  /** Discount code (upper case) → its category (best effort: none before migration 0028). */
  codeCategories: Map<string, string>;
  /** Leads the owner marked "Completed" → when (best effort: none before migration 0030). */
  completions: Map<string, Date>;
  /** Bundle id → it includes the family (Our Family Story): those bookings get the family photo release. */
  familyBundles: Map<string, boolean>;
  /** Booking id → every email sent to that family (best effort: none before migration 0044). */
  sentEmails: Map<string, SentEmailRow[]>;
  /** Booking id → its photo extras orders, newest first (best effort: none before migration 0045). */
  extras: Map<string, LeadExtrasOrder[]>;
  /** Days the extras page stays open after an offer (null = extras off or not set up). */
  extrasOpenDays: number | null;
  /** Booking id → its client gallery step (brief 09; best effort: none before migration 0053). */
  galleries: Map<string, GalleryFacts>;
  editors: Map<string, { id: string; name: string }>;
  /** Bundle id → its extra-look offer as set in Pricing (owner, Dec 15). */
  lookOffers: Map<string, Bundle["extraLook"]>;
  /** Bundle id → its candid photos line as set in Pricing (owner, Dec 16); null = off for that bundle. */
  candidOffers: Map<string, AddonLine | null>;
  /** The gallery's price per extra photo (Pricing → Photo extras): the owner adds photos at it in Leads. */
  photoCents: number | null;
  /** Booking id → extras paid after the booking was paid in full (best effort: none before migration 0063). */
  topups: Map<string, number>;
}

/**
 * Every email to these families (owner, Nov 20): about the booking itself, the request it came from, and its "Not born
 * yet" reservation (with the due-date request that started it). Booking id → newest first.
 */
async function sentEmailsByBooking(rows: Booking[]): Promise<Map<string, SentEmailRow[]>> {
  const ids = rows.map((r) => r.id);
  const db = getDb();
  const none = (what: string) => (err: unknown) => (log.error("leads", `Could not load ${what} for the emails`, { error: err as Error }), []);
  const [requests, dues] = await Promise.all([
    db.select({ bookingId: bookingRequests.bookingId, reference: bookingRequests.reference }).from(bookingRequests).where(inArray(bookingRequests.bookingId, ids)).catch(none("requests")),
    db.select({ id: dueDateReservations.id, bookingId: dueDateReservations.bookingId, reference: dueDateReservations.reference }).from(dueDateReservations).where(inArray(dueDateReservations.bookingId, ids)).catch(none("due dates")),
  ]);
  const dueRequests = dues.length
    ? await db.select({ dueId: bookingRequests.dueId, reference: bookingRequests.reference }).from(bookingRequests).where(inArray(bookingRequests.dueId, dues.map((d) => d.id))).catch(none("due-date requests"))
    : [];
  const refs = new Map(rows.map((r) => [r.id, new Set([r.bookingReference])]));
  requests.forEach((q) => q.bookingId && refs.get(q.bookingId)?.add(q.reference));
  dues.forEach((d) => {
    const mine = d.bookingId ? refs.get(d.bookingId) : undefined;
    mine?.add(d.reference);
    dueRequests.filter((q) => q.dueId === d.id).forEach((q) => mine?.add(q.reference));
  });
  const all = await sentEmailsFor([...new Set([...refs.values()].flatMap((s) => [...s]))]);
  return new Map(rows.map((r) => [r.id, all.filter((e) => refs.get(r.id)!.has(e.reference))]));
}

const leadEmailOf = (e: SentEmailRow): LeadEmail => ({
  name: emailNameOf(e.scope.replace(/[^a-zA-Z0-9_-]/g, "_")),
  subject: e.subject,
  to: e.recipient,
  status: e.status === "failed" ? "failed" : "sent",
  error: e.error,
  at: e.sentAt.toISOString(),
  deliveredAt: iso(e.deliveredAt),
  problem: e.problem ? { kind: e.problem as EmailProblem, detail: e.problemDetail, at: iso(e.problemAt) } : null,
  tracked: !e.legacyKey,
});

/** Leads marked "Completed" (owner, Nov 11): booking id → when. Best effort: none before migration 0030. */
async function completions(bookingIds?: string[]): Promise<Map<string, Date>> {
  if (bookingIds && !bookingIds.length) return new Map();
  try {
    const q = getDb().select().from(bookingCompletions);
    const rows = await (bookingIds ? q.where(inArray(bookingCompletions.bookingId, bookingIds)) : q);
    return new Map(rows.map((r) => [r.bookingId, r.completedAt]));
  } catch (err) {
    if (!isMissingTable(err)) log.error("leads", "Could not load completed leads", { error: err as Error });
    return new Map();
  }
}

const NO_EXTRAS: Extras = { emails: [], payments: [], reviews: [], consents: [], terms: [], access: [], backdrops: [], deposits: [], emailEvents: [], babies: new Map(), family: new Map(), addons: new Map(), waivers: new Map(), noticeHours: 48, codeCategories: new Map(), completions: new Map(), familyBundles: new Map(), sentEmails: new Map(), extras: new Map(), extrasOpenDays: null, galleries: new Map(), editors: new Map(), lookOffers: new Map(), candidOffers: new Map(), photoCents: null, topups: new Map() };

/** Reminder/after-session emails, payments and reviews of these bookings (empty if a table isn't there yet). */
async function extrasFor(rows: Booking[]): Promise<Extras> {
  const bookingIds = rows.map((r) => r.id);
  if (!bookingIds.length) return NO_EXTRAS;
  const db = getDb();
  const safe = <T,>(what: string, q: Promise<T[]>) =>
    q.catch((err) => {
      log.error("leads", `Could not load ${what}`, { error: err as Error });
      return [] as T[];
    });
  const [emails, payments, revs, consents, terms, access, backdrops, deposits, emailEvents, babies, family, addons, waivers, noticeHours, codeCategories, done, catalog, sentEmails, extras, extrasSettings, galleryRows, topupRows, editorRows] = await Promise.all([
    safe("emails", db.select().from(bookingEmails).where(inArray(bookingEmails.bookingId, bookingIds))),
    safe("payments", db.select().from(bookingPayments).where(inArray(bookingPayments.bookingId, bookingIds))),
    safe("reviews", db.select().from(reviews).where(inArray(reviews.bookingId, bookingIds))),
    safe("permissions", db.select().from(bookingConsents).where(inArray(bookingConsents.bookingId, bookingIds))),
    termsFor(bookingIds),
    accessFor(bookingIds),
    backdropsFor(bookingIds),
    depositsFor(bookingIds),
    emailEventsFor(rows),
    babiesFor(bookingIds),
    familyFor(bookingIds),
    addonsFor(bookingIds),
    waiversForBookings(bookingIds),
    getNoticeHoursSetting().catch(() => 48),
    categoriesForCodes(rows.map((r) => r.discountCode ?? "")),
    completions(bookingIds),
    getCatalog().catch(() => []),
    sentEmailsByBooking(rows).catch((err) => (log.error("leads", "Could not load sent emails", { error: err as Error }), new Map<string, SentEmailRow[]>())),
    extrasForBookings(bookingIds),
    getExtrasSettings().catch(() => null),
    safe("galleries", db.select({ bookingId: galleries.bookingId, stage: galleries.stage, picksSentAt: galleries.picksSentAt, deliveredAt: galleries.deliveredAt, closesAt: galleries.closesAt }).from(galleries).where(inArray(galleries.bookingId, bookingIds))),
    safe("extras payments", db.select({ bookingId: bookingTopups.bookingId, amountCents: bookingTopups.amountCents }).from(bookingTopups).where(and(inArray(bookingTopups.bookingId, bookingIds), eq(bookingTopups.status, "paid")))),
    safe("editors", db.select({ bookingId: bookingEditors.bookingId, id: adminPeople.id, name: adminPeople.name }).from(bookingEditors).innerJoin(adminPeople, eq(adminPeople.id, bookingEditors.personId)).where(inArray(bookingEditors.bookingId, bookingIds))),
  ]);
  const topups = new Map<string, number>();
  for (const t of topupRows) topups.set(t.bookingId, (topups.get(t.bookingId) ?? 0) + t.amountCents);
  const familyBundles = new Map(catalog.map((b) => [b.id, asksFamily(b)]));
  return { emails, payments, reviews: revs, consents, terms, access, backdrops, deposits, emailEvents, babies, family, addons, waivers, noticeHours, codeCategories, completions: done, familyBundles, sentEmails, extras, extrasOpenDays: extrasSettings?.enabled ? extrasSettings.openDays : null, galleries: new Map(galleryRows.map((g) => [g.bookingId, { stage: g.stage, picksSentAt: g.picksSentAt, deliveredAt: g.deliveredAt, closesAt: g.closesAt }])), lookOffers: new Map(catalog.map((b) => [b.id, b.extraLook])), candidOffers: new Map(catalog.map((b) => [b.id, filmLine(b, true)])), photoCents: extrasSettings?.extraPhotoCents ?? null, topups, editors: new Map(editorRows.map((e) => [e.bookingId, { id: e.id, name: e.name }])) };
}

/**
 * A family whose active release is an older version gets a link to sign the current one at home (owner, Nov 29: first
 * the Nov 28 families, who signed v2 on the iPad; kept for every future change). Owner area only.
 */
const resignUrlOf = (r: Booking, w: WaiverSummary | undefined) => (r.status !== "cancelled" && w?.status === "signed" && isOutdatedRelease(w.version) ? waiverResignUrl(r.bookingReference) : null);

/** The client gallery step on the card (brief 09): its pill and the "Picks" row. */
function galleryStepOf(r: Booking, x: Extras): Lead["gallery"] {
  const g = x.galleries.get(r.id);
  return g ? { stage: g.stage as NonNullable<Lead["gallery"]>["stage"], picksAt: iso(g.picksSentAt) } : null;
}

const sent = (e: BookingEmail | undefined): SentEmail | null => (e ? { status: e.status as SentEmail["status"], at: iso(e.sentAt ?? e.updatedAt), error: e.error } : null);

function afterOf(r: Booking, x: Extras): Lead["after"] {
  const current = (kind: string) => x.emails.find((e) => e.bookingId === r.id && e.kind === kind && e.sessionStart.getTime() === r.sessionStart.getTime());
  const pay = x.payments.find((p) => p.bookingId === r.id);
  const deposit = x.deposits.find((d) => d.bookingId === r.id) ?? null;
  const amountCents = amountDueCents(r, depositPaidCents(deposit));
  const next = nextCharge(r, deposit);
  const linkEmail = x.emails.filter((e) => e.bookingId === r.id && e.kind === "payment_link").sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  const review = x.reviews.find((v) => v.bookingId === r.id);
  // paid in full, then extras were added (owner, Dec 15): the same link charges just those
  const extrasOwedCents = pay?.status === "paid" ? topupOwedCents({ dueCents: amountCents, paidCents: pay.amountCents, topupsPaidCents: x.topups.get(r.id) ?? 0 }) : 0;
  const open = r.status === "confirmed" || r.status === "rescheduled";
  return {
    canSend: r.status === "confirmed" || r.status === "rescheduled",
    started: r.sessionStart.getTime() <= Date.now(),
    ended: r.sessionEnd.getTime() <= Date.now(),
    sessionDone: sent(current("after_session")),
    favorites: photosLabelOf(r, x.terms.find((t) => t.bookingId === r.id)),
    gallery: sent(current("gallery_delivered")),
    payment: {
      amountCents,
      next,
      status: pay?.status === "paid" ? "paid" : pay ? "open" : "unpaid",
      paidAt: iso(pay?.paidAt ?? null),
      extrasOwedCents,
      extrasPaidCents: x.topups.get(r.id) ?? 0,
      link: open && next.amountCents > 0 && (pay?.status !== "paid" || extrasOwedCents > 0) ? bookingPayUrl(r.bookingReference, r.locale) : null,
      linkEmail: sent(linkEmail),
    },
    review: review
      ? {
          rating: review.rating,
          body: review.body,
          displayName: review.displayName,
          consentPublic: review.consentPublic,
          ownerOkAt: iso(review.ownerOkAt),
          askOk: review.consentPublic ? null : fill(emailMessages(r.locale).reviewAsk.smsOk, { name: r.parentName.split(" ")[0], shown: review.displayName }),
          approved: review.approved,
          at: review.updatedAt.toISOString(),
        }
      : null,
    reviewAsk: open && !review && r.sessionStart.getTime() <= Date.now() ? reviewAskOf(r, x.galleries.get(r.id)) : null,
    reviewReminder: sent(current(REVIEW_REMINDER_KIND)),
  };
}

/**
 * "Text review link": their review form and a short text in their language (owner, Dec 17: "it would help us reach more
 * families"); once their gallery is delivered on the site and still open, "Text gallery and review" too (owner, Dec 19).
 */
function reviewAskOf(r: Booking, g: GalleryFacts | undefined): AfterSessionStatus["reviewAsk"] {
  const path = reviewLinkPath(r.bookingReference, r.locale);
  if (!path) return null;
  const url = `${site.url.replace(/\/$/, "")}${path}`;
  const m = emailMessages(r.locale);
  const delivered = g?.stage === "final" && g.deliveredAt && !(g.closesAt && g.closesAt.getTime() <= Date.now());
  return {
    url,
    sms: fill(m.reviewAsk.smsBody, { name: r.parentName.split(" ")[0], baby: r.babyName?.trim() || m.confirmation.babyFallback, url }),
    withGallery: delivered ? galleryAndReviewText(r, url) : null,
  };
}

function leadDepositOf(r: Booking, x: Extras): LeadDeposit | null {
  const d = x.deposits.find((v) => v.bookingId === r.id);
  if (!d) return null;
  const notice = x.terms.find((t) => t.bookingId === r.id)?.noticeHours ?? x.noticeHours;
  const abandoned = x.emails.find((e) => e.bookingId === r.id && e.kind === "deposit_abandoned");
  const linkEmail = x.emails.find((e) => e.bookingId === r.id && e.kind === "deposit_link");
  const held = r.status === "pending" && d.status === "pending" && Boolean(d.holdUntil && d.holdUntil.getTime() > Date.now());
  return {
    amountCents: d.amountCents,
    status: d.status as LeadDeposit["status"],
    paidAt: iso(d.paidAt),
    refundedAt: iso(d.refundedAt),
    refundError: d.refundError,
    holdUntil: iso(d.holdUntil),
    late: (r.sessionStart.getTime() - Date.now()) / 3_600_000 < notice,
    abandonedEmail: sent(abandoned),
    link: held ? depositPageUrl(r) : null,
    linkEmail: sent(linkEmail),
    reminders: linkEmail?.attempts ?? 0,
  };
}

/**
 * Photo extras (owner, Nov 20): the page's link, the orders, and the money: the session total, what the session got
 * paid (deposit + payment), what the extras got paid.
 */
function extrasOf(r: Booking, x: Extras): Lead["extras"] {
  const orders = x.extras.get(r.id) ?? [];
  const payment = x.payments.find((p) => p.bookingId === r.id);
  const deposit = x.deposits.find((d) => d.bookingId === r.id) ?? null;
  return {
    link: r.status === "confirmed" || r.status === "rescheduled" ? extrasUrl(r.bookingReference, r.locale) : null,
    // the page's last open day (owner, Nov 28: emailing the link from Leads opens it again)
    openUntil: x.extrasOpenDays != null && (r.status === "confirmed" || r.status === "rescheduled") ? extrasOpenUntil(r.sessionStart, x.emails.filter((e) => e.bookingId === r.id), x.extrasOpenDays) : null,
    orders,
    paidCents: orders.filter((o) => o.status === "paid").reduce((sum, o) => sum + o.totalCents, 0),
    sessionTotalCents: (r.finalPriceCents ?? r.packagePrice * 100) + (r.addonsTotalCents ?? 0) + (r.travelFeeCents ?? 0),
    sessionPaidCents: (payment?.status === "paid" ? payment.amountCents : 0) + depositPaidCents(deposit) + (x.topups.get(r.id) ?? 0),
  };
}

/** Extra looks and added photos on the card (owner, Dec 15): what's on the booking and what the owner can add. */
function lookExtrasOf(r: Booking, x: Extras): Lead["lookExtras"] {
  const now = extrasIn(x.addons.get(r.id) ?? []);
  const setups = setupsOf(r.packageInclusions ?? []);
  const offer = lookOfferOf({ extraLook: x.lookOffers.get(r.packageId) ?? null }, setups);
  // candid photos: the line on the booking (its own price and minutes), else what its bundle offers now
  const film = (x.addons.get(r.id) ?? []).find((a) => a.kind === FILM_KIND);
  const candid = film ?? x.candidOffers.get(r.packageId) ?? null;
  return {
    offer: offer ?? (now.look ? { priceCents: now.look.unitPriceCents, photos: Math.round(now.look.extraPhotos / now.look.quantity), max: now.look.quantity } : null),
    choices: [...lookChoices(setups)],
    looks: now.look?.quantity ?? 0,
    looksCents: now.look?.totalCents ?? 0,
    photos: now.photo?.quantity ?? 0,
    photoCents: now.photo?.unitPriceCents ?? x.photoCents,
    candid: candid ? { on: Boolean(film), priceCents: candid.totalCents, photos: candid.extraPhotos, minutes: candid.extraMinutes } : null,
  };
}

export function toLead(r: Booking, history: HistoryRow[] = [], x: Extras = NO_EXTRAS, duplicate?: Lead["duplicate"]): Lead {
  return {
    reference: r.bookingReference,
    status: r.status as LeadStatus,
    parentName: r.parentName,
    email: r.email,
    phone: r.phone,
    locale: r.locale,
    duplicate,
    babyName: r.babyName,
    babyAge: r.babyAge,
    babies: x.babies.get(r.id) ?? [{ name: r.babyName ?? undefined, age: r.babyAge }],
    family: x.family.get(r.id) ?? [],
    party: partyLine(r),
    bundleId: r.packageId,
    bundleName: r.packageName,
    pricing: (({ bundleId: _b, bundleName: _n, offerEndsOn: _e, note: _x, ...p }) => p)(snapshotOf(r, x.addons.get(r.id))),
    codeCategory: r.discountCode ? x.codeCategories.get(r.discountCode.trim().toUpperCase()) ?? null : null,
    completedAt: x.completions.get(r.id)?.toISOString() ?? null,
    test: r.isTest,
    sessionDate: r.sessionDate,
    start: time(r.sessionStart, r.timezone),
    end: time(r.sessionEnd, r.timezone),
    locationType: r.locationType,
    address: r.locationAddress,
    access: x.access.find((a) => a.bookingId === r.id)?.notes ?? null,
    travel: { feeCents: r.travelFeeCents, miles: r.travelMiles },
    backdrops: ((b) => (b ? { picks: b.picks, props: b.props, source: b.source, at: b.updatedAt.toISOString() } : null))(x.backdrops.find((b) => b.bookingId === r.id)),
    backdropsAllowed: setupsOf(r.packageInclusions ?? []),
    propsAllowed: propsAllowed(setupsOf(r.packageInclusions ?? [])),
    lookExtras: lookExtrasOf(r, x),
    notes: r.notes,
    inspirationPhotoId: r.inspirationPhotoId,
    calendarLinked: Boolean(r.outlookEventId) && r.status !== "cancelled",
    internalNotification: { sent: r.internalNotificationSent, at: iso(r.internalNotificationSentAt), error: r.internalNotificationError },
    history: history
      .filter((h) => h.bookingId === r.id)
      .map((h) => ({ oldDate: localDate(h.oldSessionStart, r.timezone), oldStart: time(h.oldSessionStart, r.timezone), newDate: localDate(h.newSessionStart, r.timezone), newStart: time(h.newSessionStart, r.timezone), newEnd: time(h.newSessionEnd, r.timezone), by: h.rescheduledBy as "customer" | "admin", at: h.createdAt.toISOString() })),
    sentEmails: (x.sentEmails.get(r.id) ?? []).map(leadEmailOf),
    extras: extrasOf(r, x),
    gallery: galleryStepOf(r, x),
    editor: x.editors.get(r.id) ?? null,
    after: afterOf(r, x),
    deposit: leadDepositOf(r, x),
    emailProblems: problemsOf(r, x.emailEvents).map((e) => ({ kind: e.type as EmailProblem, at: e.occurredAt.toISOString(), email: emailNameOf(e.category), detail: e.detail })),
    waiver: x.waivers.get(r.id) ?? null,
    waiverResignUrl: resignUrlOf(r, x.waivers.get(r.id)),
    // same rule as the signing screen (lib/waiver/server.ts → waiverKindFor)
    waiverKind: (x.familyBundles.get(r.packageId) ?? (x.family.get(r.id)?.length ?? 0) > 0) ? "family" : "baby",
    consents: (({ sms, smsAt, photos, photosAt }) => ({ sms, smsAt: iso(smsAt), photos, photosAt: iso(photosAt) }))(x.consents.find((c) => c.bookingId === r.id) ?? { sms: false, smsAt: null, photos: false, photosAt: null }),
    cancellation:
      r.status === "cancelled"
        ? {
            reason: r.cancellationReason,
            at: iso(r.cancelledAt),
            by: (r.cancelledBy as "customer" | "admin" | null) ?? null,
            internal: { sent: r.internalCancellationSent, at: iso(r.internalCancellationSentAt), error: r.internalCancellationError },
          }
        : null,
    bookedByOwner: isOwnerBooked(r),
    source: isOwnerSource(r.ownerSource)
      ? { label: OWNER_SOURCES[r.ownerSource], campaign: null, medium: null, content: null, term: null, landingPath: null, referrer: null, metaClick: false, at: null }
      : r.firstTouchAt || r.utmSource || r.fbclid || r.referrer || r.landingPath
        ? {
            label: sourceLabel({ utmSource: r.utmSource ?? undefined, utmMedium: r.utmMedium ?? undefined, fbclid: r.fbclid ?? undefined, referrer: r.referrer ?? undefined }),
            campaign: r.utmCampaign,
            medium: r.utmMedium,
            content: r.utmContent,
            term: r.utmTerm,
            landingPath: r.landingPath,
            referrer: r.referrer,
            metaClick: Boolean(r.fbclid),
            at: iso(r.firstTouchAt),
          }
        : null,
    createdAt: r.createdAt.toISOString(),
  };
}

const STATUSES: LeadStatus[] = ["pending", "confirmed", "rescheduled", "cancelled"];
/** Bookings with a session still on: the ones that move to "Past" after their date. */
const SESSION_STATUSES: LeadStatus[] = ["confirmed", "rescheduled"];

/**
 * "Editing" (owner, Dec 18): given to someone to edit and not delivered yet (a reopened gallery comes back);
 * editorId = only that person's ("To edit"), null = everyone's (the owner).
 */
function editingWhere(editorId: string | null) {
  const db = getDb();
  const given = db.select({ id: bookingEditors.bookingId }).from(bookingEditors).where(editorId ? eq(bookingEditors.personId, editorId) : undefined);
  const delivered = db.select({ id: galleries.bookingId }).from(galleries).where(inArray(galleries.stage, ["final", "closed"]));
  return and(ne(bookings.status, "cancelled"), inArray(bookings.id, given), notInArray(bookings.id, delivered));
}

/**
 * Newest first. "all" = every NON-cancelled lead. Counts come from the database (all leads, not this page).
 * editorId: the person signed in (someone the owner added), so "Editing" lists only theirs.
 */
export async function listLeads(filter: LeadFilter, limit = 50, offset = 0, editorId: string | null = null): Promise<LeadList> {
  const db = getDb();
  const today = todayInZone(bookingRules.timeZone);
  // "Completed" (owner, Nov 11): a marked lead moves out of its status section into Completed (All still lists it)
  const doneIds = [...(await completions()).keys()];
  const notDone = doneIds.length ? notInArray(bookings.id, doneIds) : undefined;
  const active = ne(bookings.status, "cancelled");
  const notPaid = heldForDeposit();
  // "Past" (owner, Nov 19): a confirmed or rescheduled session leaves its section PAST_AFTER_DAYS after its date
  const cutoff = addDaysKey(today, -PAST_AFTER_DAYS);
  const past = and(inArray(bookings.status, SESSION_STATUSES), lt(bookings.sessionDate, cutoff), notDone);
  const sessions = filter === "confirmed" || filter === "rescheduled";
  const editing = editingWhere(editorId);
  const where =
    filter === "editing" ? editing
    : filter === "all" ? active
    : filter === "not_paid" ? notPaid
    : filter === "completed" ? (doneIds.length ? and(active, inArray(bookings.id, doneIds)) : sql`false`)
    : filter === "past" ? past
    // Confirmed lists the rescheduled sessions too, with their own tag; Rescheduled shows only those (owner, Dec 12)
    : sessions ? and(inArray(bookings.status, filter === "confirmed" ? SESSION_STATUSES : ["rescheduled"]), gte(bookings.sessionDate, cutoff), notDone)
    : filter !== "cancelled" ? and(eq(bookings.status, filter), notDone)
    : eq(bookings.status, filter);
  // Confirmed / Rescheduled: the next session first, then the ones whose date just passed (latest first); Past: latest
  // first; the rest: newest booking first
  const order =
    sessions ? [sql`${bookings.sessionDate} < ${today}`, sql`case when ${bookings.sessionDate} >= ${today} then ${bookings.sessionStart} end asc nulls last`, desc(bookings.sessionStart), desc(bookings.createdAt)]
    : filter === "past" ? [desc(bookings.sessionStart), desc(bookings.createdAt)]
    // To edit: the oldest session first (it's been waiting longest)
    : filter === "editing" ? [bookings.sessionStart, desc(bookings.createdAt)]
    : [desc(bookings.createdAt)];
  const [rows, grouped, groupedDone, groupedPast, [notPaidCount], [editingCount]] = await Promise.all([
    db.select().from(bookings).where(where).orderBy(...order).limit(limit).offset(offset),
    db.select({ status: bookings.status, n: count() }).from(bookings).groupBy(bookings.status),
    doneIds.length ? db.select({ status: bookings.status, n: count() }).from(bookings).where(inArray(bookings.id, doneIds)).groupBy(bookings.status) : Promise.resolve([]),
    db.select({ status: bookings.status, n: count() }).from(bookings).where(past).groupBy(bookings.status),
    db.select({ n: count() }).from(bookings).where(notPaid),
    // before the deploy that adds booking_editors (0073), nobody is editing
    db.select({ n: count() }).from(bookings).where(editing).catch((err) => (isMissingTable(err) ? [{ n: 0 }] : Promise.reject(err))),
  ]);
  const counts = { all: 0, pending: 0, confirmed: 0, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: Number(notPaidCount?.n ?? 0), editing: Number(editingCount?.n ?? 0) } as Record<LeadFilter, number>;
  for (const g of grouped) {
    counts[g.status as LeadStatus] = Number(g.n);
    if (g.status !== "cancelled") counts.all += Number(g.n);
  }
  for (const g of groupedDone) {
    if (g.status === "cancelled") continue;
    counts[g.status as LeadStatus] -= Number(g.n);
    counts.completed += Number(g.n);
  }
  for (const g of groupedPast) {
    counts[g.status as LeadStatus] -= Number(g.n);
    counts.past += Number(g.n);
  }
  counts.confirmed += counts.rescheduled; // the same sessions as its list
  const ids = rows.map((r) => r.id);
  const [history, extras, money, activeContacts] = await Promise.all([
    historyFor(ids),
    extrasFor(rows),
    filter === "all" ? moneyTotals() : undefined,
    db.select({ reference: bookings.bookingReference, status: bookings.status, email: bookings.email, phone: bookings.phone }).from(bookings).where(ne(bookings.status, "cancelled")),
  ]);
  const duplicates = duplicateBookingsFor(rows.map((r) => ({ reference: r.bookingReference, status: r.status as LeadStatus, email: r.email, phone: r.phone })), activeContacts as Parameters<typeof duplicateBookingsFor>[1]);
  return { leads: rows.map((r) => toLead(r, history, extras, duplicates.get(r.bookingReference))), counts, total: counts[filter], money };
}

/** Dashboard ("Right now"): finished sessions still unpaid. */
async function moneyTotals(now = new Date()): Promise<LeadList["money"]> {
  const db = getDb();
  try {
    const [unpaid] = await db
      .select({ n: count() })
      .from(bookings)
      .leftJoin(bookingPayments, eq(bookingPayments.bookingId, bookings.id))
      .leftJoin(bookingDeposits, and(eq(bookingDeposits.bookingId, bookings.id), eq(bookingDeposits.status, "paid")))
      .where(
        and(
          inArray(bookings.status, ["confirmed", "rescheduled"]),
          lte(bookings.sessionEnd, now),
          // something still owed after a paid deposit
          sql`coalesce(${bookings.finalPriceCents}, ${bookings.packagePrice} * 100) + coalesce(${bookings.addonsTotalCents}, 0) + coalesce(${bookings.travelFeeCents}, 0) - coalesce(${bookingDeposits.amountCents}, 0) > 0`,
          sql`${bookingPayments.status} is distinct from 'paid'`,
        ),
      );
    return { unpaidCount: Number(unpaid?.n ?? 0) };
  } catch (err) {
    log.error("leads", "Could not load payment totals", { error: err as Error });
    return null;
  }
}

export async function getLead(reference: string): Promise<Lead | null> {
  const row = await getLeadRow(reference);
  if (!row) return null;
  const [history, extras, activeContacts] = await Promise.all([
    historyFor([row.id]),
    extrasFor([row]),
    getDb().select({ reference: bookings.bookingReference, status: bookings.status, email: bookings.email, phone: bookings.phone }).from(bookings).where(ne(bookings.status, "cancelled")),
  ]);
  const duplicates = duplicateBookingsFor(
    [{ reference: row.bookingReference, status: row.status as LeadStatus, email: row.email, phone: row.phone }],
    activeContacts as Parameters<typeof duplicateBookingsFor>[1],
  );
  return toLead(row, history, extras, duplicates.get(row.bookingReference));
}

export async function getLeadRow(reference: string): Promise<Booking | null> {
  const [row] = await getDb().select().from(bookings).where(eq(bookings.bookingReference, reference)).limit(1);
  return row ?? null;
}

export const isLeadFilter = (v: unknown): v is LeadFilter => v === "all" || v === "editing" || v === "completed" || v === "not_paid" || v === "past" || STATUSES.includes(v as LeadStatus);

/**
 * Permanently delete a lead (admin cleanup, e.g. test bookings). Never leaves an
 * orphaned Outlook event: an active booking is first cancelled through the
 * consistent cancellation path WITHOUT emails (Neon -> Outlook, rolled back if
 * Outlook fails). If that fails, nothing is deleted. Then the row is removed;
 * reschedule history goes with it (ON DELETE CASCADE) and the management token
 * hash lives on the row itself. If the final delete fails, the booking is left
 * cleanly cancelled (Neon and Outlook agree) and the admin can retry.
 */
export async function deleteLeadPermanently(row: Booking): Promise<void> {
  const { cancelBookingRow } = await import("@/lib/booking/cancellation");
  const { refundDeposit } = await import("@/lib/deposit/refund");
  const { closeDepositPage } = await import("@/lib/deposit/flow");
  // still on its deposit page: close it first, so nobody can pay for a booking that's gone
  if (row.status === "pending" && !(await closeDepositPage(row))) throw new BookingError("server_error", "Couldn't close its deposit page on Stripe. Please try again in a minute.");
  if (row.status !== "cancelled") {
    // a paid deposit is refunded: the record of it is about to disappear
    await cancelBookingRow(row, { reason: "Deleted by admin", by: "admin", silent: true, refundDeposit: true });
  } else {
    await refundDeposit(row);
  }
  const { log } = await import("@/lib/log");
  try {
    await getDb().delete(bookings).where(eq(bookings.id, row.id));
  } catch (err) {
    log.error("admin.leads", "Delete failed after the booking was cancelled; it stays cancelled (consistent)", { error: err as Error, reference: row.bookingReference });
    throw err;
  }
  log.info("admin.leads", "Lead permanently deleted", { reference: row.bookingReference });
}
