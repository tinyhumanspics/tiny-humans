/**
 * Database schema (Neon PostgreSQL, via Drizzle ORM).
 * Change this file, then run `npm run db:generate` to create a migration.
 */
import { sql } from "drizzle-orm";
import type { Attribution } from "@/lib/tracking/attribution";
import { bigint, boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, smallint, text, time, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { AppLocale } from "@/i18n/config";

export const bookingStatus = pgEnum("booking_status", ["pending", "confirmed", "rescheduled", "cancelled"]);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-friendly reference, e.g. TH-20261005-4821. */
    bookingReference: text("booking_reference").notNull().unique(),
    /** Same value for retries of one submission (prevents duplicate bookings). */
    requestId: text("request_id").unique(),

    packageId: text("package_id").notNull(),
    packageName: text("package_name").notNull(),
    /** Whole US dollars, taken from the bundle catalog on the server (never from the browser). */
    packagePrice: integer("package_price").notNull(),

    parentName: text("parent_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    /** Language used when booking; every later customer email follows this snapshot. */
    locale: text("locale").$type<AppLocale>().notNull().default("en"),
    babyName: text("baby_name"),
    babyAge: text("baby_age").notNull(),

    /** Every session is at the family's home today; kept flexible for the future. */
    locationType: text("location_type").notNull().default("client_home"),
    locationAddress: text("location_address").notNull(),

    /** Local date of the session (studio time zone). */
    sessionDate: date("session_date", { mode: "string" }).notNull(),
    sessionStart: timestamp("session_start", { withTimezone: true }).notNull(),
    sessionEnd: timestamp("session_end", { withTimezone: true }).notNull(),
    timezone: text("timezone").notNull(),

    notes: text("notes"),
    inspirationPhotoId: text("inspiration_photo_id"),

    status: bookingStatus("status").notNull().default("pending"),

    outlookEventId: text("outlook_event_id"),
    outlookCalendarUser: text("outlook_calendar_user"),

    confirmationEmailSent: boolean("confirmation_email_sent").notNull().default(false),
    confirmationEmailSentAt: timestamp("confirmation_email_sent_at", { withTimezone: true }),
    /** Short reason if the confirmation email failed (no secrets). */
    confirmationEmailError: text("confirmation_email_error"),

    /** Internal "new booking" notification to Tiny Humans (sent with Resend). */
    internalNotificationSent: boolean("internal_notification_sent").notNull().default(false),
    internalNotificationSentAt: timestamp("internal_notification_sent_at", { withTimezone: true }),
    internalNotificationError: text("internal_notification_error"),

    /* cancellation (customer link or admin) — the booking row is kept as history */
    cancellationReason: text("cancellation_reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: text("cancelled_by"),
    /** SHA-256 of the customer's booking-management token (cancel + reschedule links). The token itself is never stored. */
    cancelTokenHash: text("cancel_token_hash").unique(),
    cancellationEmailSent: boolean("cancellation_email_sent").notNull().default(false),
    cancellationEmailSentAt: timestamp("cancellation_email_sent_at", { withTimezone: true }),
    cancellationEmailError: text("cancellation_email_error"),
    internalCancellationSent: boolean("internal_cancellation_sent").notNull().default(false),
    internalCancellationSentAt: timestamp("internal_cancellation_sent_at", { withTimezone: true }),
    internalCancellationError: text("internal_cancellation_error"),

    /* price snapshot at booking time (never recalculated from current bundles) */
    regularPriceCents: integer("regular_price_cents"),
    offerPriceCents: integer("offer_price_cents"),
    offerLabel: text("offer_label"),
    discountCode: text("discount_code"),
    discountAmountCents: integer("discount_amount_cents"),
    finalPriceCents: integer("final_price_cents"),
    pricingType: text("pricing_type"),
    /** What the bundle included when it was booked. */
    packageInclusions: jsonb("package_inclusions").$type<string[]>(),
    /** Travel fee charged on top of the bundle (cents; null = booked before travel fees or with them off). */
    travelFeeCents: integer("travel_fee_cents"),
    /** Estimated road miles from the home base when booked (null = unknown). */
    travelMiles: integer("travel_miles"),
    /** Add-ons charged on top of the discounted bundle (cents; discounts never reduce this amount). */
    addonsTotalCents: integer("addons_total_cents"),
    /**
     * Sessions with a tiny movie (Tiny Life at Home or its add-on, owner Nov 28), from the family's link: the family name
     * for the movie, how many people counting the babies, and who's joining (parents, siblings, grandparents, other).
     */
    familyName: text("family_name"),
    partySize: integer("party_size"),
    partyGroups: text("party_groups").array(),

    /* booking source: first touch of the visit (utm tags, Meta click id, landing page, referring site origin) */
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    utmContent: text("utm_content"),
    utmTerm: text("utm_term"),
    fbclid: text("fbclid"),
    landingPath: text("landing_path"),
    referrer: text("referrer"),
    firstTouchAt: timestamp("first_touch_at", { withTimezone: true }),
    /** A booking the owner made for a family who reached out another way (brief 03): see config/booking OWNER_SOURCES. */
    ownerSource: text("owner_source"),
    /** A test family the owner made to try the client gallery (owner, Dec 4): his own email, no money, no calendar, no Meta; deleted in Leads. */
    isTest: boolean("is_test").notNull().default(false),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Only one active booking can start at a given moment (last line of defense against double booking).
    // Also in the database, not modeled here (drizzle/0015_booking_no_overlap.sql): a trigger-filled
    // `blocked_until` column (session end + buffer) and the exclusion constraint `bookings_no_overlap`, so two active
    // bookings can't overlap even when saved at the same moment (error 23P01 → "slot taken").
    uniqueIndex("bookings_active_start_idx").on(t.sessionStart).where(sql`status <> 'cancelled'`),
    index("bookings_session_date_idx").on(t.sessionDate),
    index("bookings_status_idx").on(t.status),
    index("bookings_email_idx").on(t.email),
    index("bookings_created_at_idx").on(t.createdAt),
    check("bookings_pricing_type_check", sql`${t.pricingType} is null or ${t.pricingType} in ('regular', 'offer', 'discount')`),
    check("bookings_addons_total_check", sql`${t.addonsTotalCents} is null or ${t.addonsTotalCents} >= 0`),
    check("bookings_cancelled_by_check", sql`${t.cancelledBy} is null or ${t.cancelledBy} in ('customer', 'admin')`),
    check("bookings_locale_check", sql`${t.locale} in ('en', 'es')`),
  ],
);

export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;

/* ---------------- owner-managed availability (/admin > Availability) ---------------- */

/** Weekly schedule: one row per weekday (0 = Sunday ... 6 = Saturday). */
export const availabilityWeekly = pgTable(
  "availability_weekly",
  {
    weekday: smallint("weekday").primaryKey(),
    isOpen: boolean("is_open").notNull().default(false),
    startTime: time("start_time").notNull().default("09:00"),
    endTime: time("end_time").notNull().default("18:00"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("availability_weekly_weekday_check", sql`${t.weekday} between 0 and 6`),
    check("availability_weekly_hours_check", sql`${t.endTime} > ${t.startTime}`),
  ],
);

/** Booking rules: a single row (id = 1). */
export const bookingSettingsTable = pgTable(
  "booking_settings",
  {
    id: smallint("id").primaryKey().default(1),
    minimumNoticeDays: integer("minimum_notice_days").notNull().default(1),
    bookingWindowDays: integer("booking_window_days").notNull().default(90),
    bufferMinutes: integer("buffer_minutes").notNull().default(45),
    /** Customers can reschedule online until this many hours before the session. */
    customerRescheduleNoticeHours: integer("customer_reschedule_notice_hours").notNull().default(48),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("booking_settings_single_row", sql`${t.id} = 1`),
    check("booking_settings_notice_check", sql`${t.minimumNoticeDays} between 0 and 60`),
    check("booking_settings_window_check", sql`${t.bookingWindowDays} between 1 and 365`),
    check("booking_settings_buffer_check", sql`${t.bufferMinutes} between 0 and 240`),
    check("booking_settings_reschedule_notice_check", sql`${t.customerRescheduleNoticeHours} between 0 and 336`),
  ],
);

/** Special dates: closed all day, or custom hours replacing the weekly schedule. */
export const availabilityOverrides = pgTable(
  "availability_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date", { mode: "string" }).notNull().unique(),
    isClosed: boolean("is_closed").notNull().default(true),
    startTime: time("start_time"),
    endTime: time("end_time"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "availability_overrides_hours_check",
      sql`${t.isClosed} or (${t.startTime} is not null and ${t.endTime} is not null and ${t.endTime} > ${t.startTime})`,
    ),
  ],
);

/** Manual time blocks (e.g. a personal appointment). */
export const availabilityBlocks = pgTable(
  "availability_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date", { mode: "string" }).notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("availability_blocks_date_idx").on(t.date), check("availability_blocks_hours_check", sql`${t.endTime} > ${t.startTime}`)],
);

/** Every reschedule appends a row (full history; never overwritten). */
export const bookingRescheduleHistory = pgTable(
  "booking_reschedule_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    oldSessionStart: timestamp("old_session_start", { withTimezone: true }).notNull(),
    oldSessionEnd: timestamp("old_session_end", { withTimezone: true }).notNull(),
    newSessionStart: timestamp("new_session_start", { withTimezone: true }).notNull(),
    newSessionEnd: timestamp("new_session_end", { withTimezone: true }).notNull(),
    rescheduledBy: text("rescheduled_by").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("booking_reschedule_history_booking_idx").on(t.bookingId, t.createdAt),
    check("booking_reschedule_history_by_check", sql`${t.rescheduledBy} in ('customer', 'admin')`),
  ],
);

/**
 * Scheduled customer emails (session reminders now; after-session emails later). One row per booking, kind and
 * session time: inserting the row claims the email, so it can never be sent twice, and a reschedule (new session
 * time) makes the booking due again. Failures stay visible in /admin.
 */
export const bookingEmails = pgTable(
  "booking_emails",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    /** "reminder_72h" | "reminder_24h" | "day_closed" | "after_session" | "gallery_delivered" | … */
    kind: text("kind").notNull(),
    /** The session time this email was about. */
    sessionStart: timestamp("session_start", { withTimezone: true }).notNull(),
    /** "sending" | "sent" | "failed" */
    status: text("status").notNull().default("sending"),
    attempts: integer("attempts").notNull().default(1),
    resendId: text("resend_id"),
    /** Short reason if sending failed (no secrets). */
    error: text("error"),
    /** SHA-256 of the manage-link token in this email. Valid only while the booking keeps this session time. */
    linkTokenHash: text("link_token_hash").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("booking_emails_once_idx").on(t.bookingId, t.kind, t.sessionStart),
    check("booking_emails_status_check", sql`${t.status} in ('sending', 'sent', 'failed')`),
  ],
);

export type BookingEmail = typeof bookingEmails.$inferSelect;

/**
 * Card payment after the session (Stripe Checkout, exact booked amount). One row per booking: the latest Checkout
 * Session the family opened, and whether it's paid (Stripe webhook, or checked when the family opens the link again).
 */
export const bookingPayments = pgTable(
  "booking_payments",
  {
    bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    /** "open" (payment page created) | "paid" */
    status: text("status").notNull().default("open"),
    stripeSessionId: text("stripe_session_id"),
    stripePaymentIntent: text("stripe_payment_intent"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** The add-ons its Stripe page charged, by kind ({ extra_look: 1 }), so extras added after are itemized (owner, Dec 15); null = not known. */
    addons: jsonb("addons").$type<Record<string, number>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("booking_payments_status_check", sql`${t.status} in ('open', 'paid')`)],
);

export type BookingPayment = typeof bookingPayments.$inferSelect;

/**
 * Extras added after the booking was paid in full (owner, Dec 15: an extra look added at the shoot after they paid):
 * the same pay link charges just what was added, and each such payment is a row here, so the session payment above
 * keeps what they paid first. Owed = booked total - deposit - session payment - paid top-ups.
 */
export const bookingTopups = pgTable(
  "booking_topups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    /** "open" (payment page created) | "paid" */
    status: text("status").notNull().default("open"),
    stripeSessionId: text("stripe_session_id").notNull(),
    stripePaymentIntent: text("stripe_payment_intent"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** The add-ons this page charged, by kind (one line each on Stripe); null = one "Added to your session" line. */
    addons: jsonb("addons").$type<Record<string, number>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("booking_topups_session_idx").on(t.stripeSessionId),
    index("booking_topups_booking_idx").on(t.bookingId),
    check("booking_topups_status_check", sql`${t.status} in ('open', 'paid')`),
    check("booking_topups_amount_check", sql`${t.amountCents} > 0`),
  ],
);

export type BookingTopup = typeof bookingTopups.$inferSelect;

/**
 * Optional permissions from the booking form (texts about the session; featuring the photos on the website and social
 * media), with when each was given or changed. A separate table so a missing migration can never break bookings.
 */
export const bookingConsents = pgTable("booking_consents", {
  bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
  sms: boolean("sms").notNull().default(false),
  smsAt: timestamp("sms_at", { withTimezone: true }),
  photos: boolean("photos").notNull().default(false),
  photosAt: timestamp("photos_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BookingConsent = typeof bookingConsents.$inferSelect;

/**
 * What each booking was promised when it was made, so later changes in /admin only affect new bookings:
 * the online cancel/reschedule notice (hours) and how many edited photos the bundle included (e.g. "20").
 */
export const bookingTerms = pgTable("booking_terms", {
  bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
  noticeHours: integer("notice_hours").notNull(),
  photosLabel: text("photos_label"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BookingTerm = typeof bookingTerms.$inferSelect;

/**
 * How to get in, from the booking form (gate code, parking, concierge), for the studio's calendar, /admin and the
 * 24-hour reminder. The unit number is part of `bookings.location_address`. A separate table so a missing migration
 * can never break bookings.
 */
export const bookingAccess = pgTable("booking_access", {
  bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
  notes: text("notes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BookingAccess = typeof bookingAccess.$inferSelect;

/**
 * The family's backdrop picks (one per setup; ids from config/backdrops.ts), from the booking form or the backdrop page.
 * A separate table so a missing migration can never break bookings.
 */
export const bookingBackdrops = pgTable(
  "booking_backdrops",
  {
    bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
    picks: jsonb("picks").$type<string[]>().notNull(),
    /** The prop for each look after Cozy Wrap (config/props.ts; owner, Dec 15): one for Our Little Story, two for Our Family Story. */
    props: jsonb("props").$type<string[]>().notNull().default([]),
    /** "booking" (picked while booking) | "family" (changed later on the backdrop page) | "admin" (picked in Leads, owner Dec 27) */
    source: text("source").notNull().default("booking"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("booking_backdrops_source_check", sql`${t.source} in ('booking', 'family', 'admin')`)],
);

export type BookingBackdrops = typeof bookingBackdrops.$inferSelect;

/**
 * Delivery problems Resend reported for our emails (webhook /api/resend/webhook): bounced, marked as spam, not sent
 * because the address is on Resend's suppression list, or failed. One row per webhook message and recipient (retries
 * and replays don't add rows). Shown on the family's lead in /admin. A separate table so a missing migration can never
 * break bookings.
 */
export const emailEvents = pgTable(
  "email_events",
  {
    /** "<webhook message id>/<recipient>" */
    id: text("id").primaryKey(),
    /** "bounced" | "complained" | "suppressed" | "failed" */
    type: text("type").notNull(),
    /** Resend's id of the email. */
    emailId: text("email_id"),
    /** Lowercased address the problem is about. */
    recipient: text("recipient").notNull(),
    /** The email's "booking" tag (null for emails sent before tagging). */
    bookingReference: text("booking_reference"),
    /** The email's "category" tag, e.g. "resend_customer" (the confirmation email). */
    category: text("category"),
    /** Short reason from Resend (bounce message, suppression type, failure reason). */
    detail: text("detail"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("email_events_recipient_idx").on(t.recipient),
    index("email_events_booking_idx").on(t.bookingReference),
    check("email_events_type_check", sql`${t.type} in ('bounced', 'complained', 'suppressed', 'failed')`),
  ],
);

export type EmailEvent = typeof emailEvents.$inferSelect;

/**
 * Every email sent to a family (owner, Nov 20: "every email each client got, and that it was delivered"): logged by
 * sendEmail; Resend's webhook adds delivered / bounced / spam. Studio and monitoring emails aren't logged. `reference`
 * is the booking, request or due-date reservation it was about. Earlier records were copied in by migration 0044.
 */
export const sentEmails = pgTable(
  "sent_emails",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    /** sendEmail's scope, e.g. "resend.customer" (the booking confirmation). */
    scope: text("scope").notNull(),
    /** Lowercased address it went to. */
    recipient: text("recipient").notNull(),
    subject: text("subject"),
    /** "sent" (Resend took it) | "failed" (not sent: `error` says why) */
    status: text("status").notNull(),
    error: text("error"),
    resendId: text("resend_id"),
    /** Copied from an older record (0044): "confirmation:<booking id>", "booking_emails:<id>", … */
    legacyKey: text("legacy_key"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    /** "bounced" | "complained" | "suppressed" | "failed", from Resend's webhook */
    problem: text("problem"),
    problemDetail: text("problem_detail"),
    problemAt: timestamp("problem_at", { withTimezone: true }),
  },
  (t) => [
    index("sent_emails_reference_idx").on(t.reference),
    uniqueIndex("sent_emails_resend_idx").on(t.resendId),
    uniqueIndex("sent_emails_legacy_idx").on(t.legacyKey),
    check("sent_emails_status_check", sql`${t.status} in ('sent', 'failed')`),
  ],
);

export type SentEmailRow = typeof sentEmails.$inferSelect;

/**
 * Photo extras the family can buy after the session (owner, Nov 20): prices, the cap and the delivery promises, edited in
 * /admin → Pricing. One row (id 1); no row or "off" = no extras offered.
 */
export const photoExtrasSettings = pgTable(
  "photo_extras_settings",
  {
    id: smallint("id").primaryKey().default(1),
    enabled: boolean("enabled").notNull().default(false),
    extraPhotoCents: integer("extra_photo_cents").notNull(),
    /** Most extra edited photos per booking, across all its orders (more = the full gallery). */
    maxExtras: integer("max_extras").notNull(),
    fullGalleryCents: integer("full_gallery_cents").notNull(),
    rawFilesCents: integer("raw_files_cents").notNull(),
    /** Days the extras page stays open after the sneak-peek email. */
    openDays: integer("open_days").notNull(),
    extrasDeliveryHours: integer("extras_delivery_hours").notNull(),
    fullDeliveryDays: integer("full_delivery_days").notNull(),
    rawDeliveryHours: integer("raw_delivery_hours").notNull(),
    /** Black and white picks (owner, Dec 20): how many are free per family, and the price of each one after that. */
    bwFree: integer("bw_free").notNull().default(1),
    bwPhotoCents: integer("bw_photo_cents").notNull().default(500),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("photo_extras_settings_single_row", sql`${t.id} = 1`),
    check("photo_extras_settings_prices_check", sql`${t.extraPhotoCents} between 100 and 100000 and ${t.fullGalleryCents} between 100 and 1000000 and ${t.rawFilesCents} between 100 and 1000000`),
    check("photo_extras_settings_limits_check", sql`${t.maxExtras} between 1 and 100 and ${t.openDays} between 1 and 365`),
    check("photo_extras_settings_delivery_check", sql`${t.extrasDeliveryHours} between 1 and 720 and ${t.fullDeliveryDays} between 1 and 90 and ${t.rawDeliveryHours} between 1 and 720`),
    check("photo_extras_settings_bw_check", sql`${t.bwFree} between 0 and 100 and ${t.bwPhotoCents} between 100 and 100000`),
  ],
);

/**
 * One purchase of photo extras (owner, Nov 20). The lines are copied in at checkout (kind, quantity, unit price, total,
 * delivery promise), so a later price change never changes an old order. At most one open (unpaid) order per booking:
 * opening the page again reuses it.
 */
export const photoExtraOrders = pgTable(
  "photo_extra_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    /** [{ kind: "extra_photos" | "full_gallery" | "unedited_files", quantity, unitCents, totalCents, delivery: { amount, unit } }] */
    lines: jsonb("lines").notNull(),
    /** Taken off the full gallery: what earlier orders paid for extra photos. */
    creditCents: integer("credit_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull(),
    note: text("note"),
    /** Which parent bought it (owner, Dec 27): when they split the photos, these are theirs to choose. */
    buyer: text("buyer").$type<"first" | "second">().notNull().default("first"),
    /** "open" | "paid" | "refunded" */
    status: text("status").notNull().default("open"),
    stripeSessionId: text("stripe_session_id"),
    stripePaymentIntent: text("stripe_payment_intent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  },
  (t) => [
    index("photo_extra_orders_booking_idx").on(t.bookingId),
    uniqueIndex("photo_extra_orders_open_idx").on(t.bookingId).where(sql`${t.status} = 'open'`),
    uniqueIndex("photo_extra_orders_session_idx").on(t.stripeSessionId),
    check("photo_extra_orders_status_check", sql`${t.status} in ('open', 'paid', 'refunded')`),
    check("photo_extra_orders_total_check", sql`${t.totalCents} > 0 and ${t.creditCents} >= 0`),
  ],
);

export type PhotoExtraOrder = typeof photoExtraOrders.$inferSelect;

/** A family's review of their session (from the link in the gallery email). The owner picks which to use publicly. */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    body: text("body").notNull(),
    /** Name the family chose to show with the review, e.g. "Ana M." */
    displayName: text("display_name").notNull(),
    /** The family's OK to show the review on the website. */
    consentPublic: boolean("consent_public").notNull().default(false),
    /** They left the box empty, then told the owner it's OK (owner, Dec 27): when the owner marked it. Null = they ticked it themselves. */
    ownerOkAt: timestamp("owner_ok_at", { withTimezone: true }),
    /** Owner's pick for the website (only possible with the family's OK). */
    approved: boolean("approved").notNull().default(false),
    /** The quote at the top of the English pages / the Spanish pages (owner, Dec 19): at most one each, a picked review. */
    topEn: boolean("top_en").notNull().default(false),
    topEs: boolean("top_es").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reviews_rating_check", sql`${t.rating} between 1 and 5`),
    uniqueIndex("reviews_top_en_idx").on(t.topEn).where(sql`${t.topEn}`),
    uniqueIndex("reviews_top_es_idx").on(t.topEs).where(sql`${t.topEs}`),
  ],
);

export type Review = typeof reviews.$inferSelect;

/**
 * Travel fee (/admin → Availability → Travel): one row (id = 1). Distances are measured from the home-base ZIP; the
 * first free miles cost nothing, then a price per mile; homes farther than max miles can't book online.
 * No row = travel fees off. A separate table so a missing migration can never break the availability rules.
 */
export const travelSettingsTable = pgTable(
  "travel_settings",
  {
    id: smallint("id").primaryKey().default(1),
    baseZip: text("base_zip").notNull(),
    freeMiles: integer("free_miles").notNull(),
    perMileCents: integer("per_mile_cents").notNull(),
    maxMiles: integer("max_miles").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("travel_settings_single_row", sql`${t.id} = 1`),
    check("travel_settings_zip_check", sql`${t.baseZip} ~ '^[0-9]{5}$'`),
    check("travel_settings_miles_check", sql`${t.freeMiles} between 0 and 500 and ${t.maxMiles} between 1 and 1000`),
    check("travel_settings_price_check", sql`${t.perMileCents} between 0 and 1000`),
  ],
);

/**
 * The last good copy of the owner's busy times in Outlook (Dec 12, 2026): one row (id = 1), shown on the booking
 * calendar when Microsoft is slow or down. Start, end and event id only: never what an event is about.
 * `read_at` = when it was read from Outlook, `until_at` = how far ahead it goes. lib/microsoft/calendar-copy.ts.
 */
export const calendarCopyTable = pgTable(
  "calendar_copy",
  {
    id: smallint("id").primaryKey().default(1),
    busy: jsonb("busy").$type<[start: string, end: string, eventId: string][]>().notNull(),
    untilAt: timestamp("until_at", { withTimezone: true }).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (t) => [check("calendar_copy_single_row", sql`${t.id} = 1`)],
);

/**
 * Deposits on or off (/admin → Pricing & Promotions → Deposits): one row (id = 1). On = new bookings pay their bundle's
 * deposit (bundle_deposits) on Stripe while booking, and the date is confirmed once it's paid. No row, or enabled =
 * false = no deposit (pay after the session). A separate table so a missing migration can never break the booking rules.
 */
export const depositSettingsTable = pgTable(
  "deposit_settings",
  {
    id: smallint("id").primaryKey().default(1),
    enabled: boolean("enabled").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("deposit_settings_single_row", sql`${t.id} = 1`)],
);

/**
 * Each booking's deposit (Stripe Checkout while booking). "pending": the family is on Stripe and the booking (status
 * pending) holds its slot until hold_until; "paid"; "refunded"; "expired": never paid, the hold was released (the
 * booking is cancelled); "unpaid": Stripe was down, so the booking was confirmed without it (the owner sends the link).
 * A paid deposit on a cancelled booking was kept (cancelled inside the notice window, or a no-show).
 */
export const bookingDeposits = pgTable(
  "booking_deposits",
  {
    bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    status: text("status").notNull().default("pending"),
    stripeSessionId: text("stripe_session_id"),
    stripePaymentIntent: text("stripe_payment_intent"),
    /** When the Stripe page expires and the slot is released if unpaid. */
    holdUntil: timestamp("hold_until", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundId: text("refund_id"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    /** Short reason if an automatic refund failed (refund it in Stripe). */
    refundError: text("refund_error"),
    /** Set by the request that confirms the booking after payment (a lease: a crashed one is picked up again). */
    confirmingAt: timestamp("confirming_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("booking_deposits_status_idx").on(t.status, t.holdUntil),
    check("booking_deposits_status_check", sql`${t.status} in ('pending', 'paid', 'refunded', 'expired', 'unpaid')`),
  ],
);

export type BookingDeposit = typeof bookingDeposits.$inferSelect;

/* ---------------- due-date reservations ("Not born yet", owner Nov 10) ---------------- */

/**
 * A family books with their due date instead of a session time: the bundle (and today's price, kept for them), the
 * due date and the parent's contact details, plus the deposit paid on Stripe when deposits are on. It blocks no time
 * and makes no Outlook event. When the baby is born the family (schedule link in their email) or the owner (/admin →
 * Leads → Due dates) picks the session: that creates a normal booking without a new deposit, linked here.
 * Status: pending (deposit page open) → reserved → scheduled; or cancelled / expired (deposit never paid).
 */
export const dueDateReservations = pgTable(
  "due_date_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    /** Same value for retries of one submission. */
    requestId: text("request_id").unique(),
    packageId: text("package_id").notNull(),
    packageName: text("package_name").notNull(),
    regularPriceCents: integer("regular_price_cents").notNull(),
    /** The bundle price kept for this family: the special offer when one ran the day they reserved. */
    bundlePriceCents: integer("bundle_price_cents").notNull(),
    offerLabel: text("offer_label"),
    /** Babies they expect (twins/triplets add their charge when the session is booked). */
    babyCount: integer("baby_count").notNull().default(1),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    parentName: text("parent_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    locale: text("locale").$type<AppLocale>().notNull().default("en"),
    street: text("street").notNull(),
    unit: text("unit"),
    city: text("city").notNull(),
    zip: text("zip").notNull(),
    notes: text("notes"),
    /** Travel estimate when they reserved (the booking works it out again from the address). */
    travelFeeCents: integer("travel_fee_cents"),
    travelMiles: integer("travel_miles"),
    status: text("status").notNull().default("reserved"),
    depositCents: integer("deposit_cents").notNull().default(0),
    /** none (deposits off) · pending · paid · unpaid (Stripe was down) · refunded · expired */
    depositStatus: text("deposit_status").notNull().default("none"),
    stripeSessionId: text("stripe_session_id"),
    stripePaymentIntent: text("stripe_payment_intent"),
    depositPaidAt: timestamp("deposit_paid_at", { withTimezone: true }),
    refundId: text("refund_id"),
    /** SHA-256 of the family's schedule link token (the token itself is derived from the id, never stored). */
    scheduleTokenHash: text("schedule_token_hash").notNull(),
    /** The booking made from this reservation. */
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    /** Its due date in the owner's Outlook calendar (0088), while it's there. */
    calendarEventId: text("calendar_event_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("due_date_reservations_status_idx").on(t.status, t.dueDate),
    index("due_date_reservations_token_idx").on(t.scheduleTokenHash),
    check("due_date_reservations_status_check", sql`${t.status} in ('pending', 'reserved', 'scheduling', 'scheduled', 'cancelled', 'expired')`),
    check("due_date_reservations_deposit_check", sql`${t.depositStatus} in ('none', 'pending', 'paid', 'unpaid', 'refunded', 'expired')`),
    check("due_date_reservations_babies_check", sql`${t.babyCount} between 1 and 3`),
  ],
);

export type DueDateReservation = typeof dueDateReservations.$inferSelect;

/* ---------------- pricing & promotions (/admin/pricing) ---------------- */

export const bundlesTable = pgTable(
  "bundles",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    regularPriceCents: integer("regular_price_cents").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    durationLabel: text("duration_label"),
    photosLabel: text("photos_label"),
    badge: text("badge"),
    /** The badge shows through this day (owner, Nov 28: "New" for Tiny Life's first 30 days); null = always. */
    badgeEndsOn: date("badge_ends_on", { mode: "string" }),
    active: boolean("active").notNull().default(true),
    /** Shown on the ad landing page (/home-sweet-home) and the bundles page (brief 05); off = booking only by link. */
    showOnLanding: boolean("show_on_landing").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    offerEnabled: boolean("offer_enabled").notNull().default(false),
    offerPriceCents: integer("offer_price_cents"),
    offerLabel: text("offer_label"),
    offerEndsOn: date("offer_ends_on", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("bundles_price_check", sql`${t.regularPriceCents} >= 0`),
    check("bundles_duration_check", sql`${t.durationMinutes} between 15 and 480`),
    check("bundles_offer_check", sql`${t.offerPriceCents} is null or (${t.offerPriceCents} >= 0 and ${t.offerPriceCents} < ${t.regularPriceCents})`),
  ],
);

export const bundleInclusions = pgTable(
  "bundle_inclusions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bundleId: text("bundle_id").notNull().references(() => bundlesTable.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
  },
  (t) => [index("bundle_inclusions_bundle_idx").on(t.bundleId, t.position)],
);

/**
 * Customer-facing bundle copy in languages other than the canonical English row above. Prices, durations, photo
 * counts and availability remain shared facts; only owner-editable words are translated. Missing rows keep that
 * language unpublished rather than falling back to English in production.
 */
export const bundleTranslations = pgTable(
  "bundle_translations",
  {
    bundleId: text("bundle_id").notNull().references(() => bundlesTable.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    badge: text("badge"),
    offerLabel: text("offer_label"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.bundleId, t.locale] }),
    check("bundle_translations_locale_check", sql`${t.locale} in ('es')`),
  ],
);

/** Translated inclusions keep the English row's position so reordering a bundle does not expose stale copy. */
export const bundleInclusionTranslations = pgTable(
  "bundle_inclusion_translations",
  {
    bundleId: text("bundle_id").notNull().references(() => bundlesTable.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    position: integer("position").notNull(),
    text: text("text").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.bundleId, t.locale, t.position] }),
    check("bundle_inclusion_translations_locale_check", sql`${t.locale} in ('es')`),
    check("bundle_inclusion_translations_position_check", sql`${t.position} between 0 and 11`),
  ],
);

/**
 * Owner-managed add-ons for each bundle. The first kind is `extra_baby`; the shape deliberately also supports later
 * per-unit seasonal add-ons without changing the bundle table.
 */
export const bundleAddons = pgTable(
  "bundle_addons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bundleId: text("bundle_id").notNull().references(() => bundlesTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    active: boolean("active").notNull().default(false),
    unitPriceCents: integer("unit_price_cents").notNull(),
    extraMinutes: integer("extra_minutes").notNull().default(0),
    extraPhotos: integer("extra_photos").notNull().default(0),
    maxQuantity: integer("max_quantity").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bundle_addons_bundle_kind_idx").on(t.bundleId, t.kind),
    check("bundle_addons_price_check", sql`${t.unitPriceCents} >= 0`),
    check("bundle_addons_minutes_check", sql`${t.extraMinutes} between 0 and 240`),
    check("bundle_addons_photos_check", sql`${t.extraPhotos} between 0 and 100`),
    check("bundle_addons_quantity_check", sql`${t.maxQuantity} between 1 and 9`),
  ],
);

/** Add-on line items exactly as booked; later /admin edits never change the booking. */
export const bookingAddons = pgTable(
  "booking_addons",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    totalPriceCents: integer("total_price_cents").notNull(),
    extraMinutes: integer("extra_minutes").notNull().default(0),
    extraPhotos: integer("extra_photos").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.kind] }),
    check("booking_addons_quantity_check", sql`${t.quantity} > 0`),
    check("booking_addons_price_check", sql`${t.unitPriceCents} >= 0 and ${t.totalPriceCents} >= 0`),
  ],
);

/** Every baby in a twins/triplets booking; the first baby also stays on `bookings` for backwards compatibility. */
export const bookingBabies = pgTable(
  "booking_babies",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    name: text("name"),
    age: text("age").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.position] }), check("booking_babies_position_check", sql`${t.position} between 0 and 2`)],
);

/**
 * Each baby's gender when the parent picked one (optional: boy or girl), by the baby's `booking_babies.position`.
 * Its own table (migration 0021) so bookings keep working before the migration is applied.
 */
export const bookingBabyGenders = pgTable(
  "booking_baby_genders",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    gender: text("gender").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.position] }),
    check("booking_baby_genders_position_check", sql`${t.position} between 0 and 2`),
    check("booking_baby_genders_gender_check", sql`${t.gender} in ('boy', 'girl')`),
  ],
);

/**
 * Who else is in the photos (migration 0025): family members listed on bundles that include the family, in the order
 * the parent added them. Best effort like the other per-booking extras: a database without the table only loses these.
 * Parent-typed names: never sent to Meta or analytics.
 */
export const bookingFamilyMembers = pgTable(
  "booking_family_members",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    /** config/booking.ts familyRoles */
    role: text("role").notNull(),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.position] }),
    check("booking_family_members_position_check", sql`${t.position} between 0 and 13`),
    check("booking_family_members_role_check", sql`${t.role} in ('mom', 'dad', 'sister', 'brother', 'grandma', 'grandpa', 'aunt', 'uncle', 'cousin', 'other')`),
  ],
);

/**
 * Each bundle's deposit (/admin → Pricing & Promotions → Deposits). A bundle without a row uses the default ($50,
 * DEFAULT_DEPOSIT_CENTS). New bookings only: each booking keeps the amount it paid (booking_deposits).
 */
export const bundleDeposits = pgTable(
  "bundle_deposits",
  {
    bundleId: text("bundle_id").primaryKey().references(() => bundlesTable.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("bundle_deposits_amount_check", sql`${t.amountCents} between 100 and 100000`)],
);

export const discountCodes = pgTable(
  "discount_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stored uppercase; matched case-insensitively. */
    code: text("code").notNull().unique(),
    discountType: text("discount_type").notNull(),
    /** percent: 1-100; fixed: cents */
    discountValue: integer("discount_value").notNull(),
    active: boolean("active").notNull().default(true),
    expiresOn: date("expires_on", { mode: "string" }),
    maxUses: integer("max_uses"),
    onePerEmail: boolean("one_per_email").notNull().default(false),
    internalNote: text("internal_note"),
    usesCount: integer("uses_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("discount_codes_type_check", sql`${t.discountType} in ('percent', 'fixed')`),
    check("discount_codes_value_check", sql`${t.discountValue} > 0 and (${t.discountType} <> 'percent' or ${t.discountValue} <= 100)`),
    check("discount_codes_max_uses_check", sql`${t.maxUses} is null or ${t.maxUses} > 0`),
  ],
);

/**
 * A discount code's campaign category (owner, Nov 10; migration 0028): "Thanksgiving offer", "Christmas offer", … or the
 * owner's own words. Its own table, read and written best effort, so codes and checkout work before the migration.
 */
export const discountCodeCategories = pgTable(
  "discount_code_categories",
  {
    codeId: uuid("code_id").primaryKey().references(() => discountCodes.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("discount_code_categories_length_check", sql`char_length(${t.category}) between 1 and 60`)],
);

export const discountCodeBundles = pgTable(
  "discount_code_bundles",
  {
    codeId: uuid("code_id").notNull().references(() => discountCodes.id, { onDelete: "cascade" }),
    bundleId: text("bundle_id").notNull().references(() => bundlesTable.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.codeId, t.bundleId] })],
);

export const discountCodeUsage = pgTable(
  "discount_code_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codeId: uuid("code_id").notNull().references(() => discountCodes.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    /** lower(email) when the code is one-per-email, else null (so the unique index only applies then). */
    emailKey: text("email_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("discount_code_usage_one_per_email_idx").on(t.codeId, t.emailKey), index("discount_code_usage_code_idx").on(t.codeId)],
);

/**
 * The owner's passkeys for /admin (Face ID / Touch ID / device PIN). Public keys only: nothing stored here can sign in
 * by itself. Migration 0020; until it runs, passkey sign-in stays hidden and the password works as before.
 */
export const adminPasskeys = pgTable("admin_passkeys", {
  /** WebAuthn credential ID (base64url). */
  id: text("id").primaryKey(),
  /** COSE public key bytes, base64url. */
  publicKey: text("public_key").notNull(),
  /** Signature counter (some authenticators always send 0). */
  counter: bigint("counter", { mode: "number" }).notNull().default(0),
  /** Comma-separated WebAuthn transports (internal, hybrid, usb…). */
  transports: text("transports"),
  /** "singleDevice" | "multiDevice" (synced, e.g. iCloud Keychain). */
  deviceType: text("device_type").notNull(),
  backedUp: boolean("backed_up").notNull().default(false),
  /** Which device, for the owner's list (e.g. "iPhone"). */
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export type AdminPasskey = typeof adminPasskeys.$inferSelect;

/**
 * Owner sign-in state, one row (id 1). `session_epoch` is part of every owner session: raising it signs out every
 * other device without touching ADMIN_SESSION_SECRET (which also signs the families' payment links). `user_handle` is
 * the stable WebAuthn user ID, so a device re-registering replaces its passkey instead of adding another.
 */
export const adminAuth = pgTable("admin_auth", {
  id: smallint("id").primaryKey(),
  sessionEpoch: integer("session_epoch").notNull().default(0),
  userHandle: text("user_handle"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * People the owner lets into /admin (owner, Dec 18: his brother, who edits the photos), each with their own email and
 * password. Migration 0072. The password is kept only as a scrypt hash (lib/admin/password.ts) and the invite link's
 * token only as a sha256, so nothing here can sign anyone in. Removing a person deletes the row and ends their sessions;
 * `sessions_from` ends the sessions from before their newest password.
 */
export const adminPeople = pgTable(
  "admin_people",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    inviteHash: text("invite_hash"),
    inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
    sessionsFrom: timestamp("sessions_from", { withTimezone: true }),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("admin_people_email_idx").on(sql`lower(${t.email})`), uniqueIndex("admin_people_invite_idx").on(t.inviteHash)],
);

export type AdminPerson = typeof adminPeople.$inferSelect;

/**
 * Leads the owner marked "Completed" (owner, Nov 11: "for email marketing"): the session is done, the family is a past
 * client. Its own table (migration 0030), read best effort; the booking's status doesn't change, so payment links,
 * gallery emails and reviews keep working.
 */
/** Who edits a family's photos (owner, Dec 18): one person he added per booking; gone with the person or booking. */
export const bookingEditors = pgTable(
  "booking_editors",
  {
    bookingId: uuid("booking_id")
      .primaryKey()
      .references(() => bookings.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => adminPeople.id, { onDelete: "cascade" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("booking_editors_person_idx").on(t.personId)],
);

export const bookingCompletions = pgTable("booking_completions", {
  bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Deposit reminders the owner emailed a "Not born yet" family from Leads → Due dates (owner, Nov 11). Its own table,
 * read and written best effort, so reminders still send before migration 0031 runs (bookings keep theirs in
 * booking_emails: kind deposit_link / payment_link).
 */
export const dueDepositReminders = pgTable("due_deposit_reminders", {
  reservationId: uuid("reservation_id").primaryKey().references(() => dueDateReservations.id, { onDelete: "cascade" }),
  count: integer("count").notNull().default(1),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * "Not born yet" choices (owner, Nov 11): the backdrops picked while reserving (none = "Not sure yet") and the discount
 * code they entered, with its terms kept so it comes off their session even if the code changes later. Own table,
 * read best effort (migration 0032); a code is only accepted once it exists. No FK to the code: deleting a code keeps
 * the family's terms. `usage_id` = the code use claimed once the spot is reserved (deposit paid).
 */
export const dueReservationExtras = pgTable("due_reservation_extras", {
  reservationId: uuid("reservation_id").primaryKey().references(() => dueDateReservations.id, { onDelete: "cascade" }),
  backdrops: jsonb("backdrops").$type<string[]>().notNull().default([]),
  discountCode: text("discount_code"),
  discountType: text("discount_type"),
  discountValue: integer("discount_value"),
  codeId: uuid("code_id"),
  usageId: uuid("usage_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Anonymous /book step counts per Miami day (no names, emails, IPs or ids): how many visits reached each step, by
 * bundle and by source ("Meta ads", "Direct", …). Steps: config/funnel.ts FUNNEL_STEPS (older rows: the old form's).
 */
export const funnelCounts = pgTable(
  "funnel_counts",
  {
    day: date("day").notNull(),
    step: text("step").notNull(),
    bundleId: text("bundle_id").notNull(),
    source: text("source").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.step, t.bundleId, t.source] })],
);

/* ---------------- shoots (/admin → Shoots, migration 0024) ---------------- */

/**
 * "What we always bring": sections the owners name and fill (Studio kit, Camera gear, Wardrobe, …), one item per line.
 * The migration inserts the starting sections (lib/shoots/lists.ts); after that the owners own them.
 */
export const shootBringSections = pgTable("shoot_bring_sections", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().default(""),
  items: jsonb("items").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  sort: integer("sort").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ShootBringSection = typeof shootBringSections.$inferSelect;

/**
 * A shoot's own notes. Booking shoots get a row on the owners' first save (until then everything comes from the
 * booking); their date and time always come from the booking, so a reschedule moves the shoot. Shoots without a
 * booking ("styled", e.g. a set test) keep their own day, start time and place. Deleting the booking deletes the row.
 */
export const shoots = pgTable(
  "shoots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "booking" | "styled" (no booking). */
    kind: text("kind").notNull(),
    bookingId: uuid("booking_id").unique().references(() => bookings.id, { onDelete: "cascade" }),
    /** Styled shoots only (Miami day, "HH:MM", free text). */
    date: date("date", { mode: "string" }),
    startTime: text("start_time"),
    place: text("place"),
    /** null = from the booking ("The Morales family" / "Morales"). */
    title: text("title"),
    tabLabel: text("tab_label"),
    /** "What the family asked for"; null = the booking's notes (prefill until the first edit). */
    said: text("said"),
    /** "Still to confirm" and "Bring extra", one line each. */
    confirm: jsonb("confirm").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    bringExtra: jsonb("bring_extra").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("shoots_date_idx").on(t.date),
    check("shoots_kind_check", sql`${t.kind} in ('booking', 'styled')`),
    check(
      "shoots_kind_fields_check",
      sql`(${t.kind} = 'booking' and ${t.bookingId} is not null) or (${t.kind} = 'styled' and ${t.bookingId} is null and ${t.date} is not null)`,
    ),
  ],
);

export type Shoot = typeof shoots.$inferSelect;

/**
 * Inspo (the family's + ours) and BTS-on-phones ideas of a shoot: a photo or video (Vercel Blob, never linked from
 * public pages), a link (Instagram, TikTok, …) or text only, each with one "What's the shot?" caption.
 */
export const shootInspo = pgTable(
  "shoot_inspo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shootId: uuid("shoot_id").notNull().references(() => shoots.id, { onDelete: "cascade" }),
    /** "inspo" | "bts" | "family" (family photo inspo, bundles with the family: owner, Nov 24) */
    group: text("group").notNull(),
    /** "image" | "video" | "link" | "note" */
    type: text("type").notNull(),
    blobUrl: text("blob_url"),
    blobPathname: text("blob_pathname"),
    contentType: text("content_type"),
    bytes: integer("bytes"),
    width: integer("width"),
    height: integer("height"),
    linkUrl: text("link_url"),
    /** "Instagram", "TikTok", … or the site's host name. */
    platform: text("platform"),
    caption: text("caption").notNull().default(""),
    // `who` text[] (migration 0025: "all", "baby:<n>", "fam:<n>" keys, lib/shoots/people.ts) lives only in the database,
    // like bookings.blocked_until: read and written best effort in lib/shoots/server.ts, so Shoots keeps working on a
    // database where 0025 hasn't run. Never `drizzle-kit push` (it would drop it).
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("shoot_inspo_shoot_idx").on(t.shootId, t.group, t.sort),
    check("shoot_inspo_group_check", sql`${t.group} in ('inspo', 'bts', 'family')`),
    check("shoot_inspo_type_check", sql`${t.type} in ('image', 'video', 'link', 'note')`),
    check(
      "shoot_inspo_content_check",
      sql`(${t.type} in ('image', 'video') and ${t.blobUrl} is not null and ${t.blobPathname} is not null) or (${t.type} = 'link' and ${t.linkUrl} is not null) or ${t.type} = 'note'`,
    ),
  ],
);

export type ShootInspo = typeof shootInspo.$inferSelect;

/** Ticks on a day sheet (both phones see them): one row per ticked key (lib/shoots/ticks.ts) on a Miami day. */
export const shootTicks = pgTable(
  "shoot_ticks",
  {
    date: date("date", { mode: "string" }).notNull(),
    key: text("key").notNull(),
    tickedAt: timestamp("ticked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.date, t.key] })],
);
/**
 * Signature poses (owner, Nov 24, migration 0046): the poses every shoot gets, each with the photos to follow and how to
 * set it up (the pillows under baby, one step per line). Managed once in /admin → Shoots → Signature poses; every
 * shoot folder and day sheet lists them, ticked per shoot.
 */
export const shootSignaturePoses = pgTable("shoot_signature_poses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().default(""),
  steps: jsonb("steps").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  sort: integer("sort").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ShootSignaturePose = typeof shootSignaturePoses.$inferSelect;

/** A signature pose's photos (Vercel Blob at shoots/poses/<pose id>/…, only ever shown in /admin); the first is its cover. */
export const shootSignaturePhotos = pgTable(
  "shoot_signature_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    poseId: uuid("pose_id").notNull().references(() => shootSignaturePoses.id, { onDelete: "cascade" }),
    blobUrl: text("blob_url").notNull(),
    blobPathname: text("blob_pathname").notNull(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("shoot_signature_photos_pose_idx").on(t.poseId, t.sort)],
);

export type ShootSignaturePhoto = typeof shootSignaturePhotos.$inferSelect;

/* ---------------- photo and video release (/admin → Leads, migration 0023) ---------------- */

/**
 * Photo and video releases parents sign on the iPad (owner, Nov 9). The business's record of permission, so it is
 * never deleted by app code and survives a deleted lead (`booking_id` becomes null; the snapshots stay). A signed row
 * never changes: "Sign again" inserts a new row and marks the old one superseded; a family taking permission back
 * marks it revoked. One active ("signed") release per booking (partial unique index).
 */
export const photoWaivers = pgTable(
  "photo_waivers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    /** Snapshots at signing (the booking may be deleted later). */
    bookingReference: text("booking_reference").notNull(),
    familyName: text("family_name").notNull(),
    children: jsonb("children").$type<{ name: string | null; age: string }[]>().notNull(),
    sessionDate: date("session_date", { mode: "string" }),
    /** lib/waiver/text.ts WAIVER_VERSION and the language it was read in. */
    version: text("version").notNull(),
    language: text("language").notNull(),
    /** Exactly what the parent saw (headings, paragraphs, choice labels) and its SHA-256. */
    textSnapshot: jsonb("text_snapshot").$type<Record<string, unknown>>().notNull(),
    textSha256: text("text_sha256").notNull(),
    /** Each answer by its key (lib/waiver/text.ts WAIVER_USES). */
    uses: jsonb("uses").$type<Record<string, boolean>>().notNull(),
    firstNameOk: boolean("first_name_ok").notNull(),
    signerName: text("signer_name").notNull(),
    /** "parent" | "guardian" */
    relationship: text("relationship").notNull(),
    /** The drawn signature: a PNG (base64, ≤ 100 KB), checked on the server. */
    signaturePng: text("signature_png").notNull(),
    signedAt: timestamp("signed_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent"),
    /** "signed" | "superseded" | "revoked" */
    status: text("status").notNull().default("signed"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokeNote: text("revoke_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("photo_waivers_booking_idx").on(t.bookingId),
    index("photo_waivers_reference_idx").on(t.bookingReference),
    uniqueIndex("photo_waivers_one_signed_idx").on(t.bookingId).where(sql`status = 'signed'`),
    check("photo_waivers_language_check", sql`${t.language} in ('en', 'es')`),
    check("photo_waivers_relationship_check", sql`${t.relationship} in ('parent', 'guardian')`),
    check("photo_waivers_status_check", sql`${t.status} in ('signed', 'superseded', 'revoked')`),
  ],
);

export type PhotoWaiver = typeof photoWaivers.$inferSelect;

/**
 * Each family's signed waiver as a PDF in the owner's OneDrive (owner, Dec 29: `Tiny Humans/Waivers/Baby Leo - YES -
 * website and Instagram.pdf`). One file per booking, always the release that counts today: `waiverId` and `status` say
 * which one it holds, so a new signature or a change of mind is written over it. No file id = not saved yet.
 */
export const waiverFiles = pgTable("waiver_files", {
  bookingReference: text("booking_reference").primaryKey(),
  /** The baby as on their client folder; two families never share one ("Baby Leo 2"). */
  name: text("name").notNull().unique(),
  fileId: text("file_id"),
  waiverId: uuid("waiver_id"),
  status: text("status"),
  savedAt: timestamp("saved_at", { withTimezone: true }),
});

/**
 * Failure log (brief 01): one row per silent failure (Stripe webhook, Meta CAPI, emails, Outlook calendar, booking
 * creation, unhandled API errors, daily jobs). `message` is our own wording + error codes (never customer contact
 * data); `ref` is a booking reference / event id. `alerted_at` = this row sent the owner an alert (one per area per
 * hour). Rows older than 90 days are deleted by the daily health check.
 */
export const systemEvents = pgTable(
  "system_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    area: text("area").notNull(),
    severity: text("severity").notNull(),
    message: text("message").notNull(),
    ref: text("ref"),
    alertedAt: timestamp("alerted_at", { withTimezone: true }),
  },
  (t) => [
    index("system_events_at_idx").on(t.at),
    index("system_events_area_alert_idx").on(t.area, t.alertedAt),
    check("system_events_severity_check", sql`${t.severity} in ('critical', 'error', 'warning')`),
  ],
);

export type SystemEventRow = typeof systemEvents.$inferSelect;

/**
 * Booking requests (brief 02): the new /book sends a request instead of paying. type "date" = a day + start time
 * (held for 12 h: `hold_until`, while status is "new"); "due_date" = not born yet (no hold). Prices are a snapshot of
 * what the family saw; the owner confirms by text and the existing owner booking (48 h hold + pay link) takes over.
 * status: new | confirmed | booked | declined | expired. Parent contact data only (never to Meta/analytics).
 */
export const bookingRequests = pgTable(
  "booking_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    /** The browser's id for this submission: a retried request returns the first one. */
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    locale: text("locale").notNull().default("en"),
    type: text("type").notNull(),
    status: text("status").notNull().default("new"),
    bundleId: text("bundle_id").notNull(),
    bundleName: text("bundle_name").notNull(),
    babyCount: integer("baby_count").notNull().default(1),
    /** The bundle after any running offer, the extra babies, and both together (travel is separate). */
    bundleCents: integer("bundle_cents").notNull(),
    addonsCents: integer("addons_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull(),
    pricing: jsonb("pricing").notNull(),
    slotDate: date("slot_date", { mode: "string" }),
    slotStart: text("slot_start"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    dueDate: date("due_date", { mode: "string" }),
    holdUntil: timestamp("hold_until", { withTimezone: true }),
    firstName: text("first_name").notNull(),
    /** E.164, e.g. +13055550142 */
    mobile: text("mobile").notNull(),
    email: text("email").notNull(),
    zip: text("zip").notNull(),
    travelStatus: text("travel_status"),
    travelMiles: integer("travel_miles"),
    travelFeeCents: integer("travel_fee_cents").notNull().default(0),
    textConsent: boolean("text_consent").notNull().default(false),
    consentVersion: text("consent_version"),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    /**
     * Its due-date reservation: for a "Not born yet" request, the one the owner made when confirming (deposit link);
     * for a day-and-time request sent from a reservation's schedule link, the reservation it books (kept price, paid
     * deposit).
     */
    dueId: uuid("due_id").references(() => dueDateReservations.id, { onDelete: "set null" }),
    /** The portfolio photo the family picked as inspiration ("Book a memory like this one"), passed to the booking. */
    inspirationId: text("inspiration_id"),
    /** Bundles with 2+ setups (owner, Nov 24): the family's prop ideas from /book; they become the booking's notes. */
    propIdeas: text("prop_ideas"),
    /* where the family came from (brief 03): first touch (th_src) and the visit that produced the request (th_last) */
    firstTouch: jsonb("first_touch").$type<Attribution>(),
    lastTouch: jsonb("last_touch").$type<Attribution>(),
    /** Meta ad, ad set and campaign ids (from the last touch, else the first). */
    adId: text("ad_id"),
    adsetId: text("adset_id"),
    campaignId: text("campaign_id"),
    /** Match data for Meta (Lead now, Schedule when it's booked): never sent anywhere else. */
    fbp: text("fbp"),
    fbc: text("fbc"),
    clientIp: text("client_ip"),
    userAgent: text("user_agent"),
    /** When its Lead went to Meta (one per person per 30 days; null = none sent). */
    leadSentAt: timestamp("lead_sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("booking_requests_reference_idx").on(t.reference),
    uniqueIndex("booking_requests_client_idx").on(t.clientId),
    index("booking_requests_created_idx").on(t.createdAt),
    index("booking_requests_lead_idx").on(t.leadSentAt),
    index("booking_requests_hold_idx").on(t.slotDate).where(sql`status = 'new' AND type = 'date'`),
    check("booking_requests_type_check", sql`${t.type} in ('date', 'due_date')`),
    check("booking_requests_status_check", sql`${t.status} in ('new', 'confirmed', 'booked', 'declined', 'expired')`),
    check("booking_requests_locale_check", sql`${t.locale} in ('en', 'es')`),
    check("booking_requests_when_check", sql`(${t.type} = 'date' AND ${t.slotDate} IS NOT NULL AND ${t.startsAt} IS NOT NULL) OR (${t.type} = 'due_date' AND ${t.dueDate} IS NOT NULL)`),
  ],
);

export type BookingRequestRow = typeof bookingRequests.$inferSelect;

/**
 * /admin → Quotes / Booking → "Send a booking link" (owner, Nov 19): the session a family agreed with the owner (by
 * Instagram, text…): bundle, babies (age, name), home ZIP and day (time optional). The family's link opens /book filled
 * in; they add their own details and send the request. Only the token's SHA-256 hash is stored. Used once: the
 * request it made is linked here, and confirming that request carries the babies and the source into the booking.
 */
export const bookingLinks = pgTable(
  "booking_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    locale: text("locale").notNull().default("en"),
    bundleId: text("bundle_id").notNull(),
    /** One per baby, in order: the age option, the name and boy or girl (both optional). */
    babies: jsonb("babies").$type<{ age: string; name?: string; gender?: "boy" | "girl" }[]>().notNull(),
    zip: text("zip").notNull(),
    slotDate: date("slot_date", { mode: "string" }).notNull(),
    /** "HH:MM"; null = they pick the time that day. */
    slotStart: text("slot_start"),
    /** How they reached the owner (config/booking.ts OWNER_SOURCES). */
    source: text("source").notNull(),
    requestId: uuid("request_id").references(() => bookingRequests.id, { onDelete: "set null" }),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("booking_links_token_idx").on(t.tokenHash), index("booking_links_request_idx").on(t.requestId), check("booking_links_locale_check", sql`${t.locale} in ('en', 'es')`)],
);

export type BookingLinkRow = typeof bookingLinks.$inferSelect;

/**
 * Client gallery (brief 09) on/off, /admin → Settings (owner): off = today's Pixieset fields on the card and nothing
 * changes for families. Client folders are made on booking confirmation either way. One row.
 */
export const gallerySettings = pgTable(
  "gallery_settings",
  {
    id: smallint("id").primaryKey().default(1),
    enabled: boolean("enabled").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("gallery_settings_single_row", sql`${t.id} = 1`)],
);

/**
 * A family's photos (brief 09): their OneDrive folders (item ids, never paths: the owner can rename folders) and where
 * their gallery stands. Made when the booking is confirmed (folders first; stage "new" until the sneak peek is sent).
 * Photos stay in OneDrive; nothing is copied anywhere else.
 * - folder_source: "made" (on confirmation or "Make it now") or "linked" (an existing Clients/* folder the owner chose).
 * - folder_error / folder_tried_at: the last failed attempt (retried by the daily cron and "Make it now"); also a short
 *   lease so two confirmations at once make one folder.
 * - pick_limit: the owner's number ("Photos they can choose"; null = the bundle's photos). Extra photos bought are
 *   added on top when it's read.
 */
export const galleries = pgTable(
  "galleries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    stage: text("stage").notNull().default("new"),
    clientFolderId: text("client_folder_id"),
    peekFolderId: text("peek_folder_id"),
    finalFolderId: text("final_folder_id"),
    picksFolderId: text("picks_folder_id"),
    /** "New picks" (owner, Dec 18): what they chose after delivery, the ones to edit now. */
    newPicksFolderId: text("new_picks_folder_id"),
    /** "Finalized video" (owner, Dec 12): only the Tiny Life at Home bundle. */
    videoFolderId: text("video_folder_id"),
    /** A folder per round of picks, Their picks › Round N (owner, Dec 19; new bookings). Their names had numbers until Dec 26. */
    roundFolders: boolean("numbered_folders").notNull().default(false),
    /** "Clean up the folder" (owner, Dec 19): when the sneak peek and picks folders went to OneDrive's Recycle bin. */
    cleanedUpAt: timestamp("cleaned_up_at", { withTimezone: true }),
    folderName: text("folder_name"),
    folderSource: text("folder_source"),
    folderError: text("folder_error"),
    folderTriedAt: timestamp("folder_tried_at", { withTimezone: true }),
    pickLimit: integer("pick_limit"),
    watermark: boolean("watermark").notNull().default(true),
    /**
     * "Ask them to pay first" (owner, Dec 26): while they owe their balance, the sneak peek shows small previews and
     * hearts; a photo opens big, picks are sent and files download once it's paid. Off e.g. when they paid by cash.
     */
    payFirst: boolean("pay_first").notNull().default(true),
    /** Free black and white photos, kept from when they first sent their picks (owner, Dec 26); null = today's number. */
    bwFree: integer("bw_free"),
    /** Finished photos get the logo in the middle until the balance is paid (owner, Dec 4: a switch in "3 · Deliver"). */
    finalWatermark: boolean("final_watermark").notNull().default(true),
    /**
     * Their sneak peek and picks happened on Pixieset; the site delivers only the finished photos (owner, Dec 5: "Deliver
     * on the new site instead"). They don't choose on the site.
     */
    finalOnly: boolean("final_only").notNull().default(false),
    /** "Full edited gallery" on their card (owner, Dec 15): every photo edited, nothing to choose (also when bought on /extras). */
    fullGallery: boolean("full_gallery").notNull().default(false),
    /** "Let them download the sneak peek" (owner, Dec 15): the original (RAW) files, e.g. once they buy them. Off by default. */
    peekDownloads: boolean("peek_downloads").notNull().default(false),
    /** "Let them download the finished photos" (owner, Dec 15): off = view only, even after they pay. */
    finalDownloads: boolean("final_downloads").notNull().default(true),
    /** "Email them: your RAW files are ready" (owner, Dec 15): when it last went out. */
    rawReadyAt: timestamp("raw_ready_at", { withTimezone: true }),
    coverItemId: text("cover_item_id"),
    note: text("note"),
    /** The finished photos' order (owner, Dec 17: dragged on their card): OneDrive item ids; photos not in it follow, A to Z. */
    finalOrder: jsonb("final_order").$type<string[]>(),
    sneakPeekSentAt: timestamp("sneak_peek_sent_at", { withTimezone: true }),
    picksSentAt: timestamp("picks_sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    closesAt: timestamp("closes_at", { withTimezone: true }),
    closingReminderSentAt: timestamp("closing_reminder_sent_at", { withTimezone: true }),
    familyTokenHash: text("family_token_hash"),
    /** The family link's number: "Make a new link" counts up, so an old link never works again (null = never made). */
    familyLinkVersion: integer("family_link_version"),
    /** "Email them: your extra photos are ready" (owner, Dec 4): extra picks sent before this are done. */
    extrasReadyAt: timestamp("extras_ready_at", { withTimezone: true }),
    /** "No, thanks" to the second ask (owner, Dec 13; lib/waiver/second-ask.ts): the gallery doesn't ask again. */
    portfolioDeclinedAt: timestamp("portfolio_declined_at", { withTimezone: true }),
    /**
     * The second parent (owner, Dec 27): signs in with their own email and gets the gallery's emails. Both pick from one
     * list, or with `secondSplit` each has their own number: theirs is `secondPickLimit`, the rest are the first parent's.
     */
    secondName: text("second_name"),
    secondEmail: text("second_email"),
    secondSplit: boolean("second_split").notNull().default(false),
    secondPickLimit: integer("second_pick_limit"),
    /** Their last gallery email: when it went out, or why it didn't. */
    secondEmailedAt: timestamp("second_emailed_at", { withTimezone: true }),
    secondEmailError: text("second_email_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("galleries_booking_idx").on(t.bookingId),
    uniqueIndex("galleries_family_token_idx").on(t.familyTokenHash),
    index("galleries_folder_retry_idx").on(t.folderTriedAt).where(sql`${t.clientFolderId} is null`),
    check("galleries_stage_check", sql`${t.stage} in ('new', 'peek', 'editing', 'final', 'closed')`),
    check("galleries_folder_source_check", sql`${t.folderSource} is null or ${t.folderSource} in ('made', 'linked')`),
    check("galleries_pick_limit_check", sql`${t.pickLimit} is null or ${t.pickLimit} between 1 and 500`),
  ],
);

export type GalleryRow = typeof galleries.$inferSelect;

/** The sneak peek photos a family chose (OneDrive item ids). sent_at: once sent they can't change (extra rounds add more). */
export const galleryPicks = pgTable(
  "gallery_picks",
  {
    galleryId: uuid("gallery_id").notNull().references(() => galleries.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    fileName: text("file_name").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** The round it was sent in (owner, Dec 19); null for picks sent before rounds (1 before delivery, 2 after). */
    roundNo: integer("round_no"),
    /** They want this one in black and white (owner, Dec 20); it can't change once sent. */
    bw: boolean("bw").notNull().default(false),
    /** Which parent chose it (owner, Dec 27): who booked, or the second parent (lib/gallery/parents.ts). */
    who: text("who").$type<"first" | "second">().notNull().default("first"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.galleryId, t.itemId] })],
);

/** Hearts on the final photos (the family's own list). */
export const galleryFavorites = pgTable(
  "gallery_favorites",
  {
    galleryId: uuid("gallery_id").notNull().references(() => galleries.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    fileName: text("file_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.galleryId, t.itemId] })],
);

/** Gallery sign-in codes: hashes only, 10 minutes, 5 tries. */
export const galleryLoginCodes = pgTable(
  "gallery_login_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    emailHash: text("email_hash").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gallery_login_codes_email_idx").on(t.emailHash, t.createdAt)],
);

/**
 * To do (owner, Dec 16): the owner's own to-dos ("+ Add your own to-do"). The automatic ones are worked out from the
 * bookings each time; only a hand tick on one of those is kept, in todo_ticks.
 */
export const ownerTodos = pgTable("owner_todos", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  dueOn: date("due_on"),
  /** "HH:MM", Miami time; with a day and no time it goes in the calendar at 9:00 am. */
  dueTime: text("due_time"),
  /** Its event in the Outlook calendar (the one with the sessions), while it's there. */
  calendarEventId: text("calendar_event_id"),
  doneAt: timestamp("done_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** An automatic to-do the owner ticked by hand, by its key (e.g. `deliver:TH-1234:2026-12-09T…`), and what it said. */
export const todoTicks = pgTable("todo_ticks", {
  key: text("key").primaryKey(),
  title: text("title").notNull(),
  tickedAt: timestamp("ticked_at", { withTimezone: true }).notNull().defaultNow(),
});
