/**
 * Errors the booking system shows to families. `message` is always safe to
 * display; internal details are logged server-side, never sent to the browser.
 */
export type BookingErrorCode =
  | "invalid_request"
  | "slot_unavailable"
  | "not_found"
  | "not_configured"
  | "calendar_unavailable"
  | "reschedule_closed"
  | "cancel_closed"
  | "in_progress"
  | "server_error";

const STATUS: Record<BookingErrorCode, number> = {
  invalid_request: 400,
  slot_unavailable: 409,
  not_found: 404,
  not_configured: 503,
  calendar_unavailable: 502,
  reschedule_closed: 403,
  cancel_closed: 403,
  in_progress: 409,
  server_error: 500,
};

/**
 * Why it can't be booked, when the form should act on it ("trip_day": the home's ZIP code → pick another day; "code":
 * their discount code stopped working → the price without it, and they can send again).
 */
export type BookingErrorReason = "trip_day" | "code";

export class BookingError extends Error {
  readonly code: BookingErrorCode;
  readonly status: number;
  readonly reason?: BookingErrorReason;
  constructor(code: BookingErrorCode, message: string, reason?: BookingErrorReason) {
    super(message);
    this.name = "BookingError";
    this.code = code;
    this.status = STATUS[code];
    this.reason = reason;
  }
}

export const friendly = {
  slotTaken: "That time was just booked. Please pick another time.",
  rescheduleTaken: "That time was just booked. Please choose another available time.",
  calendar: "We couldn't reach our calendar just now. Please try again in a minute.",
  server: "Something went wrong saving your booking. Please try again, or email hello@tinyhumans.photography.",
  notConfigured: "Online booking isn't available right now. Please email hello@tinyhumans.photography to book.",
  inProgress: "We're still saving your booking. One moment, please.",
};
