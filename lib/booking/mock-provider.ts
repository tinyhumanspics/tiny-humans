import { builtInCatalog } from "@/lib/pricing/catalog";
import { computeQuote, type PriceQuote } from "@/lib/pricing/engine";
import { CODE_MESSAGES, type PricingAdapter } from "@/lib/pricing/types";
import { bookingRules } from "@/config/booking";
import { todayInZone } from "./timezone";
import { availabilityForRange } from "./availability";
import { defaultAvailabilityRules } from "@/lib/availability/defaults";
import type { AvailabilityRules } from "@/lib/availability/types";
import { BookingError, friendly } from "./errors";
import { cancelClosedText, rescheduleClosedText } from "./reschedule-policy";
import { generateBookingReference } from "./reference";
import { formatAddress } from "./templates";
import type { Lead } from "@/lib/leads/types";
import { sourceLabel } from "@/lib/tracking/attribution";
import type {
  CancelOptions,
  CancellationSummary,
  ManagedBooking,
  AvailabilityQuery,
  BookingProvider,
  BookingRequest,
  BookingResult,
  DayAvailability,
  TimeSlot,
} from "./types";
import { addMinutes, formatTimeLabel } from "./dates";
import { extraBabyLine, familyLimit, offersFilm, sessionMinutes, withAddons, type BookingBaby } from "./extra-babies";
import { asksFamily, cleanFamily } from "./family";
import { heldIntervals } from "@/lib/requests/holds";
import { holdsBetween } from "@/lib/requests/store";

/** Deterministic pseudo-random number in [0,1) for a string seed. */
function seeded(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * MOCK provider. Nothing here touches a real calendar.
 * Uses the owner's availability rules, plus simulated bookings
 * (some days "fully booked", some times taken).
 */
export class MockBookingProvider implements BookingProvider {
  readonly name = "mock";

  /** Where the owner's availability rules come from (Neon, or the defaults without a database). */
  constructor(
    private readonly rules: () => Promise<AvailabilityRules> = async () => defaultAvailabilityRules(),
    /** Bundles + codes (Neon, or the built-in bundles without a database). */
    private readonly pricing: PricingAdapter = { bundles: async () => builtInCatalog(), validateCode: async () => ({ ok: false, reason: "notFound", message: CODE_MESSAGES.notFound }) },
  ) {}

  private async bundle(id: string) {
    return (await this.pricing.bundles()).find((b) => b.id === id && b.active !== false);
  }

  async quote(bundleId: string, code?: string, email?: string, babyCount = 1, familyCount = 0, _dueToken?: string, film = false): Promise<PriceQuote> {
    const b = await this.bundle(bundleId);
    if (!b) throw new BookingError("invalid_request", "That bundle isn't available anymore. Please choose another one.");
    const today = todayInZone(bookingRules.timeZone);
    if (babyCount > 1 && !extraBabyLine(b, babyCount)) throw new BookingError("invalid_request", "That bundle doesn't offer this baby count.");
    const family = asksFamily(b) ? familyCount : 0;
    if (family > familyLimit(b, babyCount)) throw new BookingError("invalid_request", "That's more family members than this bundle includes. Please remove one.");
    if (!code?.trim()) return withAddons(computeQuote(b, today), b, babyCount, family, film);
    const check = await this.pricing.validateCode(code, bundleId, email);
    if (!check.ok) throw new BookingError("invalid_request", check.message);
    return withAddons(computeQuote(b, today, check.terms), b, babyCount, family, film);
  }

  async getAvailability(query: AvailabilityQuery): Promise<DayAvailability[]> {
    await wait(250);
    const bundle = await this.bundle(query.bundleId);
    if (!bundle) throw new BookingError("invalid_request", "That bundle isn't available anymore. Please choose another one.");
    const count = query.babyCount ?? 1;
    if (count > 1 && !extraBabyLine(bundle, count)) throw new BookingError("invalid_request", "That bundle doesn't offer this baby count.");
    const minutes = sessionMinutes(bundle, count, Boolean(query.film) && offersFilm(bundle));
    const rules = await this.rules();
    // times held by new booking requests (brief 02), like the real calendar
    const held = heldIntervals(await holdsBetween(query.from, query.to), new Date());
    // The owner's real rules, plus simulated existing bookings so the preview looks lived-in.
    return availabilityForRange(query.from, query.to, minutes, held, rules).map((day) =>
      seeded(`full-${day.date}`) < 0.16 ? { date: day.date, slots: [] } : { date: day.date, slots: day.slots.filter((t) => seeded(`${day.date}-${t.start}`) > 0.25) },
    );
  }

  /** Mock bookings: kept in the server's memory. Nothing real is created. */
  private store = mockStore();

  async createBooking(request: BookingRequest): Promise<BookingResult> {
    await wait(700);
    // due-date reservations live in the database (Outlook mode only)
    if (request.dueReservationId) throw new BookingError("invalid_request", "Due-date reservations need the database.");
    const b = await this.bundle(request.bundleId);
    if (!b) throw new BookingError("invalid_request", "That bundle isn't available anymore. Please choose another one.");
    const babies: BookingBaby[] = request.babies?.length ? request.babies : [{ name: request.contact.babyName, age: request.contact.babyAge }];
    const family = asksFamily(b) ? cleanFamily(request.family) : [];
    const film = Boolean(request.film) && offersFilm(b);
    const pricing = await this.quote(request.bundleId, request.discountCode, request.contact.email, babies.length, family.length, undefined, film);
    request = { ...request, babies, family, film, slot: { ...request.slot, end: addMinutes(request.slot.start, sessionMinutes(b, babies.length, film)), label: formatTimeLabel(request.slot.start) } };
    const token = randomToken();
    const result: BookingResult = {
      id: generateBookingReference(),
      status: "mock",
      request,
      createdAt: new Date().toISOString(),
      pricing,
      rescheduleNoticeHours: (await this.rules()).limits.rescheduleNoticeHours,
      preview: { cancelToken: token },
    };
    const all = this.store.read();
    all.push({ result, token, status: "confirmed", cancellation: null, history: [] });
    this.store.write(all);
    return result;
  }

  async getCancellation(token: string): Promise<CancellationSummary> {
    await wait(200);
    const rec = this.store.read().find((r) => r.token === token);
    if (!rec) throw new BookingError("not_found", "This cancellation link isn't valid. Please reply to your confirmation email and we'll help.");
    return mockSummary(rec, rec.result.rescheduleNoticeHours ?? (await this.rulesNow()).limits.rescheduleNoticeHours);
  }

  async cancelWithToken(token: string, reason: string): Promise<CancellationSummary> {
    const rec = this.store.read().find((r) => r.token === token);
    if (!rec) throw new BookingError("not_found", "This cancellation link isn't valid. Please reply to your confirmation email and we'll help.");
    const s = await this.getCancellation(token);
    if (s.status === "active" && !s.canCancel) throw new BookingError("cancel_closed", cancelClosedText(s.noticeHours));
    await this.cancelBooking(rec.result.id, { reason, by: "customer" });
    return this.getCancellation(token);
  }

  async cancelBooking(reference: string, opts?: CancelOptions): Promise<void> {
    await wait(400);
    const all = this.store.read();
    const rec = all.find((r) => r.result.id === reference);
    if (!rec) throw new BookingError("not_found", "We couldn't find that booking.");
    if (rec.status === "cancelled") return;
    rec.status = "cancelled";
    rec.cancellation = { reason: opts?.reason ?? "Cancelled", at: new Date().toISOString(), by: opts?.by ?? "admin" };
    this.store.write(all);
  }

  private async rulesNow() {
    return this.rules();
  }

  private recordFor(token: string): MockRecord {
    const rec = this.store.read().find((r) => r.token === token);
    if (!rec) throw new BookingError("not_found", "This link isn't valid anymore. Please use the link in your most recent Tiny Humans email, or reply to it and we'll help.");
    return rec;
  }

  async getManagedBooking(token: string): Promise<ManagedBooking> {
    await wait(200);
    const rec = this.recordFor(token);
    return mockManaged(rec, rec.result.rescheduleNoticeHours ?? (await this.rulesNow()).limits.rescheduleNoticeHours);
  }

  async getRescheduleAvailability(token: string, from: string, to: string): Promise<DayAvailability[]> {
    const rec = this.recordFor(token);
    if (!mockManaged(rec, rec.result.rescheduleNoticeHours ?? (await this.rulesNow()).limits.rescheduleNoticeHours).canReschedule) return [];
    return this.getAvailability({ bundleId: rec.result.request.bundleId, babyCount: rec.result.request.babies?.length ?? 1, from, to });
  }

  async rescheduleWithToken(token: string, slot: { date: string; start: string }): Promise<ManagedBooking> {
    const rec = this.recordFor(token);
    const hours = rec.result.rescheduleNoticeHours ?? (await this.rulesNow()).limits.rescheduleNoticeHours;
    const m = mockManaged(rec, hours);
    if (m.status === "cancelled") throw new BookingError("invalid_request", "This booking has already been cancelled.");
    if (!m.canReschedule) throw new BookingError("reschedule_closed", rescheduleClosedText(hours));
    await this.moveBooking(rec.result.id, slot, "customer");
    return this.getManagedBooking(token);
  }

  async rescheduleBooking(reference: string, slot: Pick<TimeSlot, "date" | "start">): Promise<BookingResult> {
    return this.moveBooking(reference, slot, "admin");
  }

  private async moveBooking(reference: string, slot: Pick<TimeSlot, "date" | "start">, by: "customer" | "admin"): Promise<BookingResult> {
    await wait(300);
    const all = this.store.read();
    const rec = all.find((r) => r.result.id === reference);
    if (!rec || rec.status === "cancelled") throw new BookingError("not_found", "We couldn't find that booking.");
    const old0 = rec.result.request.slot;
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const minutes = old0.end ? toMin(old0.end) - toMin(old0.start) : 60;
    const [day] = await this.availabilityFor(minutes, slot.date);
    if (!day?.slots.some((s) => s.start === slot.start)) throw new BookingError("slot_unavailable", friendly.rescheduleTaken);
    const old = rec.result.request.slot;
    const end = addMinutes(slot.start, minutes);
    rec.history = [...(rec.history ?? []), { oldDate: old.date, oldStart: old.start, oldEnd: old.end, newDate: slot.date, newStart: slot.start, newEnd: end, by, at: new Date().toISOString() }];
    rec.result = { ...rec.result, request: { ...rec.result.request, slot: { id: `${slot.date}T${slot.start}`, date: slot.date, start: slot.start, end, label: formatTimeLabel(slot.start) } } };
    rec.status = "rescheduled";
    this.store.write(all);
    return rec.result;
  }

  /** Availability for a session length (rescheduling keeps the booking's own length). */
  private async availabilityFor(minutes: number, date: string) {
    const rules = await this.rules();
    return availabilityForRange(date, date, minutes, [], rules);
  }

  /** Prototype /admin > Leads: permanent delete. */
  deleteLead(reference: string): void {
    this.store.write(this.store.read().filter((r) => r.result.id !== reference));
  }

  /** Prototype /admin > Leads. */
  listLeads(): Lead[] {
    return this.store.read().map(mockLead).reverse();
  }
}

/* ---------------- mock storage ---------------- */

export interface MockRecord {
  result: BookingResult;
  token: string;
  status: "confirmed" | "rescheduled" | "cancelled";
  cancellation: { reason: string; at: string; by: "customer" | "admin" } | null;
  history?: { oldDate: string; oldStart: string; oldEnd: string; newDate: string; newStart: string; newEnd: string; by: "customer" | "admin"; at: string }[];
}

function mockManaged(rec: MockRecord, noticeHours: number): ManagedBooking {
  const r = rec.result.request;
  const startMs = new Date(`${r.slot.date}T${r.slot.start}:00`).getTime();
  const status = rec.status === "cancelled" ? "cancelled" : startMs <= Date.now() ? "past" : "active";
  return {
    reference: rec.result.id,
    bundleId: r.bundleId,
    bundleName: rec.result.pricing?.bundleName ?? r.bundleId,
    date: r.slot.date,
    start: r.slot.start,
    end: r.slot.end,
    location: formatAddress(r.address),
    parentFirstName: r.contact.parentName.split(" ")[0],
    status,
    canReschedule: status === "active" && (startMs - Date.now()) / 3_600_000 >= noticeHours,
    rescheduleNoticeHours: noticeHours,
  };
}

let memory: MockRecord[] = [];

/** Mock bookings live in the server's memory (BOOKING_PROVIDER=mock: local development and tests). */
function mockStore() {
  return {
    read: (): MockRecord[] => memory,
    write(records: MockRecord[]) {
      memory = records;
    },
  };
}

function randomToken(): string {
  const b = new Uint8Array(32);
  globalThis.crypto.getRandomValues(b);
  let s = "";
  b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function mockSummary(rec: MockRecord, noticeHours: number): CancellationSummary {
  const r = rec.result.request;
  const startMs = new Date(`${r.slot.date}T${r.slot.start}:00`).getTime();
  const past = startMs <= Date.now();
  const status = rec.status === "cancelled" ? "cancelled" : past ? "past" : "active";
  return {
    reference: rec.result.id,
    bundleId: r.bundleId,
    bundleName: rec.result.pricing?.bundleName ?? r.bundleId,
    date: r.slot.date,
    start: r.slot.start,
    end: r.slot.end,
    parentFirstName: r.contact.parentName.split(" ")[0],
    status,
    canCancel: status === "active" && (startMs - Date.now()) / 3_600_000 >= noticeHours,
    noticeHours,
  };
}

function mockLead(rec: MockRecord): Lead {
  const r = rec.result.request;
  const p: PriceQuote = rec.result.pricing ?? { bundleId: r.bundleId, bundleName: r.bundleId, regularCents: 0, offerCents: null, offerLabel: null, offerEndsOn: null, discountCode: null, discountCents: 0, finalCents: 0, addons: [], addonsCents: 0, totalCents: 0, pricingType: "regular" };
  const sent = { sent: false, at: null, error: "mock mode (nothing sent)" };
  return {
    reference: rec.result.id,
    status: rec.status,
    parentName: r.contact.parentName,
    email: r.contact.email,
    phone: r.contact.phone,
    babyName: r.contact.babyName ?? null,
    babyAge: r.contact.babyAge,
    babies: r.babies ?? [{ name: r.contact.babyName, age: r.contact.babyAge }],
    family: r.family ?? [],
    bundleId: r.bundleId,
    bundleName: p.bundleName,
    pricing: { regularCents: p.regularCents, offerCents: p.offerCents, offerLabel: p.offerLabel, discountCode: p.discountCode, discountCents: p.discountCents, finalCents: p.finalCents, addons: p.addons, addonsCents: p.addonsCents, totalCents: p.totalCents, pricingType: p.pricingType },
    codeCategory: null,
    sessionDate: r.slot.date,
    start: r.slot.start,
    end: r.slot.end,
    locationType: "client_home",
    address: formatAddress(r.address),
    access: r.address.accessNotes ?? null,
    notes: r.contact.notes ?? null,
    inspirationPhotoId: r.inspirationPhotoId ?? null,
    calendarLinked: false,
    internalNotification: sent,
    sentEmails: [],
    source: r.attribution
      ? { label: sourceLabel(r.attribution), campaign: r.attribution.utmCampaign ?? null, medium: r.attribution.utmMedium ?? null, content: r.attribution.utmContent ?? null, term: r.attribution.utmTerm ?? null, landingPath: r.attribution.landingPath ?? null, referrer: r.attribution.referrer ?? null, metaClick: Boolean(r.attribution.fbclid), at: r.attribution.at }
      : null,
    history: (rec.history ?? []).map((h) => ({ oldDate: h.oldDate, oldStart: h.oldStart, newDate: h.newDate, newStart: h.newStart, newEnd: h.newEnd, by: h.by, at: h.at })),
    cancellation: rec.cancellation ? { ...rec.cancellation, internal: sent } : null,
    createdAt: rec.result.createdAt,
  };
}
