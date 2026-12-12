import type { AvailabilityQuery, BookingClient, CancellationSummary, DayAvailability, ManagedBooking, PriceQuote } from "./types";
import type { BookingErrorCode, BookingErrorReason } from "./errors";

type BookingApiErrorCode = BookingErrorCode | "network" | "rate_limited";

/** Error from the booking API; `message` is already friendly and safe to show. */
export class BookingApiError extends Error {
  readonly code: BookingApiErrorCode;
  readonly reason?: BookingErrorReason;
  constructor(code: BookingApiErrorCode, message: string, reason?: BookingErrorReason) {
    super(message);
    this.name = "BookingApiError";
    this.code = code;
    this.reason = reason;
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init });
  } catch {
    throw new BookingApiError("network", "We couldn't connect. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data as { error?: string; code?: BookingApiErrorCode; reason?: string };
    throw new BookingApiError(e.code ?? "server_error", e.error ?? "Something went wrong. Please try again.", e.reason === "trip_day" ? "trip_day" : undefined);
  }
  return data as T;
}

/**
 * Open days: a dropped connection or a server hiccup is tried once more before the family hears about it. Not
 * "calendar_unavailable": the server already tried Outlook twice and its saved copy.
 */
async function openDays(url: string): Promise<DayAvailability[]> {
  const load = () => call<{ days: DayAvailability[] }>(url).then((r) => r.days);
  try {
    return await load();
  } catch (err) {
    if (!(err instanceof BookingApiError) || (err.code !== "network" && err.code !== "server_error")) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    return load();
  }
}

/** Browser side of the booking system: talks to /api/booking/* (the server picks the provider). */
export class HttpBookingClient implements BookingClient {
  readonly name = "http";

  getAvailability(q: AvailabilityQuery): Promise<DayAvailability[]> {
    const params = new URLSearchParams({ bundle: q.bundleId, babies: String(q.babyCount ?? 1), from: q.from, to: q.to });
    if (q.zip && /^\d{5}$/.test(q.zip)) params.set("zip", q.zip);
    if (q.film) params.set("film", "1");
    return openDays(`/api/booking/availability?${params}`);
  }

  quote(bundleId: string, code?: string, email?: string, babyCount = 1, familyCount = 0, dueToken?: string): Promise<PriceQuote> {
    return call<{ quote: PriceQuote }>("/api/booking/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ bundleId, code, email, babyCount, familyCount, dueToken }) }).then((r) => r.quote);
  }

  getCancellation(token: string): Promise<CancellationSummary> {
    return call<{ booking: CancellationSummary }>(`/api/booking/cancel?token=${encodeURIComponent(token)}`).then((r) => r.booking);
  }

  getManagedBooking(token: string): Promise<ManagedBooking> {
    return call<{ booking: ManagedBooking }>(`/api/booking/manage?token=${encodeURIComponent(token)}`).then((r) => r.booking);
  }

  getRescheduleAvailability(token: string, from: string, to: string): Promise<DayAvailability[]> {
    const q = new URLSearchParams({ token, from, to });
    return openDays(`/api/booking/manage/availability?${q}`);
  }

  rescheduleWithToken(token: string, slot: { date: string; start: string }): Promise<ManagedBooking> {
    return call<{ booking: ManagedBooking }>("/api/booking/manage/reschedule", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, date: slot.date, start: slot.start }),
    }).then((r) => r.booking);
  }

  cancelWithToken(token: string, reason: string): Promise<CancellationSummary> {
    return call<{ booking: CancellationSummary }>("/api/booking/cancel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, reason }),
    }).then((r) => r.booking);
  }
}
