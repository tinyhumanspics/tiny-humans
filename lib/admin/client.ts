"use client";

import { parseSettings } from "@/lib/settings/defaults";
import type { SiteSettings, SpanishPublicationStatus } from "@/lib/settings/types";
import type { AvailabilityRules, BookingLimits, CloseDayResult, ClosedDayImpact, DateOverride, TimeBlock, WeeklyDay } from "@/lib/availability/types";
import type { Lead, LeadFilter, LeadList } from "@/lib/leads/types";
import type { DashboardPeriod } from "@/lib/admin/dashboard-period";
import type { Dashboard } from "@/lib/admin/dashboard-types";
import type { SlotCount } from "@/lib/admin/slots";
import type { TravelExample, TravelSettings } from "@/lib/travel/types";
import type { DepositSettings } from "@/lib/deposit/types";
import type { ExtrasSettings } from "@/lib/photo-extras/types";
import type { AdminBundle } from "@/lib/pricing/types";
import type { DiscountCode } from "@/lib/pricing/types";
import type { BundleInput, CodeInput, OfferForAllInput } from "@/lib/pricing/validation";
import type { QuoteResult } from "@/lib/quotes/types";
import type { DueReservationRow } from "@/lib/due-date/types";
import type { RequestConfirmed, RequestListItem } from "@/lib/requests/types";
import type { BookingLinkInput, BookingLinkMade } from "@/lib/booking-links/types";
import type { ClientFolderChoice, ClientGalleryView, TestFamily, TestFamilyInput } from "@/lib/gallery/types";
import type { AppLocale } from "@/i18n/config";
import type { Who } from "@/lib/gallery/parents";
import type { TodoList, TodoSaved } from "@/lib/todo/types";
import type { WebsiteReview } from "@/lib/reviews/public";
import type { GalleryBoard } from "@/lib/gallery/board-types";

/** /admin → Settings → Reviews on the website. `ready` false = no database. */
export interface WebsiteReviewList {
  ready: boolean;
  reviews: WebsiteReview[];
}

/** /admin → Leads → Due dates. `ready` false = migration 0026 not run yet. */
export interface DueList {
  reservations: DueReservationRow[];
  ready: boolean;
  error?: string;
}

/** What the owner area needs: the /api/admin routes. */
export interface AdminApi {
  /** `person`: someone the owner added is signed in (null = the owner). */
  session(): Promise<{ authenticated: boolean; person: { name: string; email: string } | null; authConfigured: boolean; storageConfigured: boolean }>;
  login(email: string, password: string): Promise<{ ok: boolean; error?: string }>;
  logout(): Promise<void>;
  getSettings(): Promise<SiteSettings>;
  saveSettings(settings: SiteSettings): Promise<SiteSettings>;
  getSpanishPublication(): Promise<SpanishPublicationStatus>;
  setSpanishPublication(enabled: boolean): Promise<{ settings: SiteSettings; status: SpanishPublicationStatus }>;
  uploadPhoto(file: Blob): Promise<{ src: string }>;
  /* availability (owner only) */
  getAvailability(): Promise<{ rules: AvailabilityRules; databaseConfigured: boolean }>;
  saveWeekly(weekly: WeeklyDay[], limits: BookingLimits): Promise<AvailabilityRules>;
  saveOverride(o: DateOverride): Promise<AvailabilityRules>;
  deleteOverride(date: string): Promise<AvailabilityRules>;
  closedDayImpact(date: string): Promise<ClosedDayImpact>;
  closeDayAndNotify(date: string, note?: string): Promise<CloseDayResult>;
  closeDayWithoutEmail(date: string): Promise<CloseDayResult>;
  addBlock(b: Omit<TimeBlock, "id">): Promise<AvailabilityRules>;
  deleteBlock(id: string): Promise<AvailabilityRules>;
  /** Travel fee settings (null = not saved yet, fees off) + example fees. */
  getTravel(): Promise<{ settings: TravelSettings | null; examples: TravelExample[]; databaseConfigured: boolean }>;
  saveTravel(s: TravelSettings): Promise<{ settings: TravelSettings | null; examples: TravelExample[] }>;
  /** Deposits on/off + each bundle's amount (null = the database or its table isn't there). `stripeReady`: Stripe can take them. */
  getDeposit(): Promise<{ settings: DepositSettings | null; stripeReady: boolean; databaseConfigured: boolean }>;
  saveDeposit(s: { enabled: boolean; amounts: Record<string, number> }): Promise<{ settings: DepositSettings | null; stripeReady: boolean }>;
  /** Photo extras after the session (null = not saved yet: none offered). */
  getExtras(): Promise<{ settings: ExtrasSettings | null; stripeReady: boolean; databaseConfigured: boolean }>;
  saveExtras(s: ExtrasSettings): Promise<{ settings: ExtrasSettings | null; stripeReady: boolean }>;
  /* leads (owner only) */
  listLeads(filter: LeadFilter, offset?: number): Promise<LeadList>;
  /** One family's lead, by reference (a link from To do opens it whichever tab it is in). */
  getLead(reference: string): Promise<Lead>;
  /** The To do list (owner, Dec 16). */
  todos(): Promise<TodoList>;
  /** Tick a to-do or put it back, add your own, or delete your own: the fresh list. */
  todoAction(action: { action: "done"; key: string; title: string; done: boolean } | { action: "add"; title: string; dueOn: string | null; dueTime: string | null } | { action: "remove"; id: string }): Promise<TodoSaved>;
  /** The dashboard: this month, or `period` (Miami dates, both included). */
  dashboard(period?: DashboardPeriod): Promise<Dashboard>;
  /** Booked, pending and open slots of `period`. */
  slots(period: DashboardPeriod): Promise<SlotCount>;
  cancelLead(reference: string, reason: string, refundDeposit?: boolean): Promise<Lead>;
  /** Refund a paid deposit by hand (e.g. after a refund failed, or a kept deposit the owner gives back). */
  refundDeposit(reference: string): Promise<Lead>;
  /** The family's deposit link: emailed (`email`) or prepared to copy; a released time is held again first (if free). */
  depositLink(reference: string, email: boolean): Promise<Lead>;
  leadAvailability(reference: string, from: string, to: string): Promise<import("@/lib/booking/types").DayAvailability[]>;
  rescheduleLead(reference: string, slot: { date: string; start: string }): Promise<Lead>;
  deleteLead(reference: string): Promise<void>;
  /** After the session (server mode only). */
  sendSneakPeek(reference: string, galleryUrl: string, favorites: string): Promise<Lead>;
  galleryDelivered(reference: string, galleryUrl?: string, downloadPin?: string): Promise<Lead>;
  setReviewApproved(reference: string, approved: boolean, saidOk?: boolean): Promise<Lead>;
  setConsent(reference: string, change: { sms?: boolean; photos?: boolean }): Promise<Lead>;
  /** Mark a lead "Completed" (moves to Leads → Completed) or take it back. */
  setCompleted(reference: string, completed: boolean): Promise<Lead>;
  /** Who edits their photos (owner, Dec 18): someone he added, or null (him); emailed = they got an email. */
  assignEditor(reference: string, personId: string | null): Promise<{ lead: Lead; emailed: boolean }>;
  emailPaymentLink(reference: string): Promise<Lead>;
  /** Email the family their photo extras link; the page opens again (owner, Nov 28). */
  emailExtrasLink(reference: string): Promise<Lead>;
  /** "Check with Stripe": asks Stripe whether this booking was paid (backup for a missed webhook). */
  checkPayment(reference: string): Promise<Lead>;
  /** Looks & extras (owner, Dec 15): the family's props (past the included ones = extra looks) and/or photos to add. */
  saveLookExtras(reference: string, change: { props?: string[]; photos?: number }): Promise<Lead>;
  /** Leads: the family's backdrops, picked for them (owner, Dec 27). Nothing is emailed. */
  saveBackdrops(reference: string, picks: string[]): Promise<Lead>;
  /** Leads: candid photos (the Tiny Life add-on) on or off a booking; the session gets its minutes longer or shorter. */
  saveCandid(reference: string, on: boolean): Promise<Lead>;
  /** The "Delivered" tick on a paid photo extras order (sends nothing). */
  setExtrasDelivered(reference: string, orderId: string, delivered: boolean): Promise<Lead>;
  /* pricing & promotions (owner only) */
  getPricing(): Promise<{ bundles: AdminBundle[]; codes: DiscountCode[]; databaseConfigured: boolean }>;
  saveBundle(b: BundleInput): Promise<AdminBundle[]>;
  deleteBundle(id: string): Promise<AdminBundle[]>;
  saveCode(c: CodeInput): Promise<DiscountCode[]>;
  deleteCode(id: string): Promise<DiscountCode[]>;
  /** The same "% off" offer on every active bundle; returns the bundles and how many got it. */
  applyOfferToAll(o: OfferForAllInput): Promise<{ bundles: AdminBundle[]; count: number }>;
  endOffersForAll(): Promise<AdminBundle[]>;
  /** Several bundles' price, length and photos in one save (owner, Nov 28). */
  saveQuickPrices(rows: { id: string; price: number; durationMinutes: number; photos: string | null }[]): Promise<{ bundles: AdminBundle[]; count: number }>;
  /* due-date reservations ("Not born yet", owner only) */
  listDueDates(): Promise<DueList>;
  bookDueDate(input: { id: string; date: string; start: string; babyAge: string; babyName?: string; film?: boolean }): Promise<DueList & { booked: string }>;
  cancelDueDate(id: string, refund: boolean): Promise<DueList & { refunded: boolean; refundError?: string }>;
  /** Leads → Due dates: email a "Not born yet" family the link to pay their missing deposit. */
  remindDueDeposit(id: string): Promise<{ ok: true }>;
  /** Leads → Due dates: delete a reservation whose deposit isn't paid (e.g. a test). */
  deleteDueDate(id: string): Promise<{ ok: true }>;
  /* quotes (owner only): every bundle's price for a ZIP code */
  getQuote(zip: string, babies: number, family: number, percent?: number): Promise<QuoteResult>;
  /** Quotes / Booking: open times for a family (no online minimum notice). */
  ownerSlots(q: { bundle: string; babies: number; film?: boolean; from: string; to: string }): Promise<import("@/lib/booking/types").DayAvailability[]>;
  /** Quotes / Booking: "Send a booking link" (owner, Nov 19): the family's link and a text with it. */
  makeBookingLink(input: BookingLinkInput): Promise<BookingLinkMade>;
  /** Requests: the website's booking requests, newest first. `notReady` = migration 0037 not run yet. */
  listRequests(): Promise<{ requests: RequestListItem[]; notReady?: string }>;
  /** Requests: "Confirm & send pay link" (or "Other time" with `slot`): the booking or reservation, its link and the text. */
  confirmRequest(id: string, slot?: { date: string; start: string }): Promise<RequestConfirmed>;
  /** Requests: "Decline", optionally with a polite email. */
  declineRequest(id: string, email: boolean): Promise<{ emailed: boolean; emailError?: string }>;
  /** Requests: "Delete", for good (tests). */
  deleteRequest(id: string): Promise<void>;
  /* client gallery (brief 09) */
  /** Settings: the "Client gallery" switch. */
  /** Families → Galleries (owner, Dec 19): every family's gallery, sorted by what's next. */
  galleryBoard(): Promise<GalleryBoard>;
  /** Settings: "Reviews on the website" (owner, Dec 19): the ones the family said OK to show, and the top quote per language. */
  websiteReviews(): Promise<WebsiteReviewList>;
  setWebsiteReview(change: { reference: string; approved: boolean } | { reference: string; locale: AppLocale; on: boolean }): Promise<WebsiteReviewList>;
  getGallerySwitch(): Promise<{ enabled: boolean; databaseConfigured: boolean }>;
  setGallerySwitch(enabled: boolean): Promise<{ enabled: boolean; databaseConfigured: boolean }>;
  /** Settings: "Try it with a test family" (owner, Dec 4): the one there is now, and making it. */
  testFamily(): Promise<TestFamily | null>;
  makeTestFamily(input: TestFamilyInput): Promise<TestFamily>;
  /** A family's OneDrive folder and sneak peek photo count. */
  clientGallery(reference: string): Promise<ClientGalleryView>;
  /** "Make it now": the family's folders. */
  makeClientFolder(reference: string): Promise<ClientGalleryView>;
  /** "Change folder": use an existing Tiny Humans/Clients folder. */
  linkClientFolder(reference: string, folderId: string): Promise<ClientGalleryView>;
  /** The folders in Tiny Humans/Clients. */
  clientFolders(): Promise<ClientFolderChoice[]>;
  /**
   * A family's gallery: "Photos they can choose" (null = the bundle's), watermark, "Deliver on the new site instead",
   * sneak peek email, unlock (after delivery: N more to choose), copy again, deliver, "Send the gallery email again", "Open 30 more days", "Clean up the folder", and a test
   * family's "Pretend they paid".
   */
  galleryAction(
    reference: string,
    action:
      | { action: "limit"; value: number | null }
      | { action: "watermark" | "pay-first" | "final-watermark" | "final-only" | "full-gallery" | "peek-downloads" | "final-downloads" | "test-paid"; on: boolean }
      | { action: "deliver"; email: boolean; cover: string | null; note: string }
      | { action: "save-final"; cover: string | null; note: string }
      | { action: "sneak-peek" | "unlock" | "copy" | "email-gallery" | "more-days" | "clean-up" }
      | { action: "send-raw" | "extras-ready"; email: boolean }
      | { action: "email-gallery-again"; locale: AppLocale }
      | { action: "final-order"; ids: string[] }
      | { action: "reopen-more"; count: number; who?: Who }
      | { action: "second-parent"; name: string; email: string; split: { first: number; second: number } | null }
      | { action: "second-remove" | "second-email" | "start-editing" },
  ): Promise<{ view: ClientGalleryView; lead: Lead }>;
}

async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong. Try again.");
  return data as T;
}

const httpApi: AdminApi = {
  session: async () => json(await fetch("/api/admin/session", { cache: "no-store" })),
  login: async (email, password) => {
    const res = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: (data as { error?: string }).error };
  },
  logout: async () => {
    await fetch("/api/admin/logout", { method: "POST" });
  },
  getSettings: async () => parseSettings(await json(await fetch("/api/admin/settings", { cache: "no-store" }))),
  saveSettings: async (s) =>
    parseSettings(await json(await fetch("/api/admin/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(s) }))),
  getSpanishPublication: async () => json(await fetch("/api/admin/spanish", { cache: "no-store" })),
  setSpanishPublication: async (enabled) => {
    const result = await json<{ settings: unknown; status: SpanishPublicationStatus }>(
      await fetch("/api/admin/spanish", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled }) }),
    );
    return { settings: parseSettings(result.settings), status: result.status };
  },
  uploadPhoto: async (file) => {
    const form = new FormData();
    form.append("file", file, "photo.jpg");
    return json(await fetch("/api/admin/photos", { method: "POST", body: form }));
  },
  getAvailability: async () => json(await fetch("/api/admin/availability", { cache: "no-store" })),
  saveWeekly: async (weekly, limits) =>
    (await json<{ rules: AvailabilityRules }>(await fetch("/api/admin/availability", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ weekly, limits }) }))).rules,
  saveOverride: async (o) =>
    (await json<{ rules: AvailabilityRules }>(await fetch("/api/admin/availability/overrides", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }))).rules,
  deleteOverride: async (date) => (await json<{ rules: AvailabilityRules }>(await fetch(`/api/admin/availability/overrides?date=${date}`, { method: "DELETE" }))).rules,
  closedDayImpact: async (date) =>
    (await json<{ impact: ClosedDayImpact }>(await fetch(`/api/admin/availability/close-day?${new URLSearchParams({ date })}`, { cache: "no-store" }))).impact,
  closeDayAndNotify: async (date, note) =>
    json(await fetch("/api/admin/availability/close-day", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, note, notify: true }) })),
  closeDayWithoutEmail: async (date) =>
    json(await fetch("/api/admin/availability/close-day", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, notify: false }) })),
  addBlock: async (b) =>
    (await json<{ rules: AvailabilityRules }>(await fetch("/api/admin/availability/blocks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }))).rules,
  deleteBlock: async (id) => (await json<{ rules: AvailabilityRules }>(await fetch(`/api/admin/availability/blocks?id=${id}`, { method: "DELETE" }))).rules,
  getTravel: async () => json(await fetch("/api/admin/travel", { cache: "no-store" })),
  saveTravel: async (s) => json(await fetch("/api/admin/travel", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(s) })),
  getDeposit: async () => json(await fetch("/api/admin/deposit", { cache: "no-store" })),
  saveDeposit: async (s) => json(await fetch("/api/admin/deposit", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(s) })),
  getExtras: async () => json(await fetch("/api/admin/photo-extras", { cache: "no-store" })),
  saveExtras: async (s) => json(await fetch("/api/admin/photo-extras", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(s) })),
  leadAvailability: async (reference, from, to) =>
    (await json<{ days: import("@/lib/booking/types").DayAvailability[] }>(await fetch(`/api/admin/leads/availability?${new URLSearchParams({ reference, from, to })}`, { cache: "no-store" }))).days,
  rescheduleLead: async (reference, slot) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/reschedule", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, ...slot }) }))).lead,
  getPricing: async () => json(await fetch("/api/admin/pricing", { cache: "no-store" })),
  saveBundle: async (b) => (await json<{ bundles: AdminBundle[] }>(await fetch("/api/admin/pricing/bundles", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }))).bundles,
  deleteBundle: async (id) => (await json<{ bundles: AdminBundle[] }>(await fetch(`/api/admin/pricing/bundles?id=${encodeURIComponent(id)}`, { method: "DELETE" }))).bundles,
  saveCode: async (c) => (await json<{ codes: DiscountCode[] }>(await fetch("/api/admin/pricing/codes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) }))).codes,
  deleteCode: async (id) => (await json<{ codes: DiscountCode[] }>(await fetch(`/api/admin/pricing/codes?id=${id}`, { method: "DELETE" }))).codes,
  applyOfferToAll: async (o) => json(await fetch("/api/admin/pricing/offer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) })),
  endOffersForAll: async () => (await json<{ bundles: AdminBundle[] }>(await fetch("/api/admin/pricing/offer", { method: "DELETE" }))).bundles,
  saveQuickPrices: async (rows) => json(await fetch("/api/admin/pricing/quick", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ bundles: rows }) })),
  listDueDates: async () => json(await fetch("/api/admin/due-dates", { cache: "no-store" })),
  bookDueDate: async (input) => json(await fetch("/api/admin/due-dates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "book", ...input }) })),
  cancelDueDate: async (id, refund) => json(await fetch("/api/admin/due-dates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "cancel", id, refund }) })),
  remindDueDeposit: async (id) => json(await fetch("/api/admin/due-dates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "remind", id }) })),
  deleteDueDate: async (id) => json(await fetch("/api/admin/due-dates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "delete", id }) })),
  ownerSlots: async (q) =>
    (await json<{ days: import("@/lib/booking/types").DayAvailability[] }>(await fetch(`/api/admin/booking/slots?${new URLSearchParams({ bundle: q.bundle, babies: String(q.babies), from: q.from, to: q.to, ...(q.film ? { film: "1" } : {}) })}`, { cache: "no-store" }))).days,
  makeBookingLink: async (input) => json<BookingLinkMade>(await fetch("/api/admin/booking-links", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) })),
  listRequests: async () => json(await fetch("/api/admin/requests", { cache: "no-store" })),
  confirmRequest: async (id, slot) => json(await fetch("/api/admin/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "confirm", id, ...(slot ? { slot } : {}) }) })),
  deleteRequest: async (id) => {
    await json(await fetch("/api/admin/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "delete", id }) }));
  },
  declineRequest: async (id, email) => json(await fetch("/api/admin/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "decline", id, email }) })),
  getQuote: async (zip, babies, family, percent = 0) => json(await fetch(`/api/admin/quote?${new URLSearchParams({ zip, babies: String(babies), family: String(family), percent: String(percent) })}`, { cache: "no-store" })),
  deleteLead: async (reference) => {
    await json(await fetch("/api/admin/leads/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, confirm: "DELETE" }) }));
  },
  listLeads: async (filter, offset = 0) => json(await fetch(`/api/admin/leads?status=${filter}&offset=${offset}`, { cache: "no-store" })),
  getLead: async (reference) => (await json<{ lead: Lead }>(await fetch(`/api/admin/leads?reference=${encodeURIComponent(reference)}`, { cache: "no-store" }))).lead,
  todos: async () => json(await fetch("/api/admin/todos", { cache: "no-store" })),
  todoAction: async (action) => json(await fetch("/api/admin/todos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) })),
  dashboard: async (period) => json(await fetch(`/api/admin/dashboard${period ? `?${new URLSearchParams({ from: period.from, to: period.to })}` : ""}`, { cache: "no-store" })),
  slots: async (period) => json(await fetch(`/api/admin/dashboard/slots?${new URLSearchParams({ from: period.from, to: period.to })}`, { cache: "no-store" })),
  cancelLead: async (reference, reason, refundDeposit) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/cancel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, reason, refundDeposit }) }))).lead,
  refundDeposit: async (reference) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/deposit-refund", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference }) }))).lead,
  depositLink: async (reference, email) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/deposit-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, email }) }))).lead,
  sendSneakPeek: async (reference, galleryUrl, favorites) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/after-session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, galleryUrl, favorites }) }))).lead,
  galleryDelivered: async (reference, galleryUrl, downloadPin) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, galleryUrl, downloadPin }) }))).lead,
  setReviewApproved: async (reference, approved, saidOk) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, approved, saidOk }) }))).lead,
  assignEditor: async (reference, personId) =>
    json(await fetch("/api/admin/leads/editor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, personId }) })),
  setCompleted: async (reference, completed) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/complete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, completed }) }))).lead,
  setConsent: async (reference, change) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, ...change }) }))).lead,
  emailPaymentLink: async (reference) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/payment-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference }) }))).lead,
  emailExtrasLink: async (reference) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/extras-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference }) }))).lead,
  checkPayment: async (reference) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/payment-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference }) }))).lead,
  saveLookExtras: async (reference, change) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/look-extras", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, ...change }) }))).lead,
  saveBackdrops: async (reference, picks) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/backdrops", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, picks }) }))).lead,
  saveCandid: async (reference, on) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/candid", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, on }) }))).lead,
  setExtrasDelivered: async (reference, orderId, delivered) =>
    (await json<{ lead: Lead }>(await fetch("/api/admin/leads/extras-delivered", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, orderId, delivered }) }))).lead,
  galleryBoard: async () => json(await fetch("/api/admin/galleries", { cache: "no-store" })),
  websiteReviews: async () => json(await fetch("/api/admin/reviews", { cache: "no-store" })),
  setWebsiteReview: async (change) => json(await fetch("/api/admin/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) })),
  getGallerySwitch: async () => json(await fetch("/api/admin/client-gallery/settings", { cache: "no-store" })),
  setGallerySwitch: async (enabled) => json(await fetch("/api/admin/client-gallery/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled }) })),
  testFamily: async () => (await json<{ family: TestFamily | null }>(await fetch("/api/admin/client-gallery/test", { cache: "no-store" }))).family,
  makeTestFamily: async (input) =>
    (await json<{ family: TestFamily }>(await fetch("/api/admin/client-gallery/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }))).family,
  clientGallery: async (reference) => (await json<{ view: ClientGalleryView }>(await fetch(`/api/admin/client-gallery?reference=${encodeURIComponent(reference)}`, { cache: "no-store" }))).view,
  makeClientFolder: async (reference) =>
    (await json<{ view: ClientGalleryView }>(await fetch("/api/admin/client-gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, action: "make" }) }))).view,
  linkClientFolder: async (reference, folderId) =>
    (await json<{ view: ClientGalleryView }>(await fetch("/api/admin/client-gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, action: "link", folderId }) }))).view,
  galleryAction: async (reference, action) => json(await fetch("/api/admin/client-gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, ...action }) })),
  clientFolders: async () => (await json<{ folders: ClientFolderChoice[] }>(await fetch("/api/admin/client-gallery/folders", { cache: "no-store" }))).folders,
};

export function getAdminApi(): AdminApi {
  return httpApi;
}

/** Shrink a photo in the browser before upload (max 2000px, JPEG). */
export async function preparePhoto(file: File, maxSide = 2000, quality = 0.86): Promise<{ blob: Blob; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(`"${file.name}" isn't a photo this browser can open.`));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * scale);
    const height = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't process that photo."))), "image/jpeg", quality));
    return { blob, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** "Fill in Spanish for me" (owner, Nov 11): is automatic translation on (ANTHROPIC_API_KEY in Vercel)? */
export async function translationStatus(): Promise<boolean> {
  const res = await fetch("/api/admin/translate", { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return false;
  return Boolean(((await res.json()) as { on?: boolean }).on);
}

/** The owner's English website words → Spanish (same order). `on: false` = translation is off (the English comes back). */
export async function translateToSpanish(texts: string[]): Promise<{ on: boolean; spanish: string[] }> {
  const res = await fetch("/api/admin/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ texts }) });
  const data = (await res.json().catch(() => ({}))) as { on?: boolean; spanish?: string[]; error?: string };
  if (!res.ok || !Array.isArray(data.spanish)) throw new Error(data.error ?? "Couldn't translate just now.");
  return { on: Boolean(data.on), spanish: data.spanish };
}
