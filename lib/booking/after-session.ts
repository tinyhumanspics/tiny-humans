import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { site } from "@/config/site";
import { getDb } from "@/lib/db/client";
import { bookingEmails, bookingPayments, bookings, reviews, type Booking, type BookingDeposit } from "@/lib/db/schema";
import { EmailSendError, emailConfig, sendEmail } from "@/lib/email/resend";
import { galleryDeliveredEmail, paymentLinkEmail, sneakPeekEmail } from "@/lib/email";
import { bookingPayUrl, reviewLinkPath } from "@/lib/payments/link";
import { getSiteSettings } from "@/lib/settings/server";
import { log } from "@/lib/log";
import { BookingError } from "./errors";
import { createCancelToken, hashCancelToken, looksLikeCancelToken } from "./cancel-token";
import { depositOf, depositPaidCents } from "@/lib/deposit/server";
import type { AppLocale } from "@/i18n/config";
import { localePath } from "@/i18n/path";
import { extrasOfferFor } from "@/lib/photo-extras/server";
import { extrasOwedAfterPaid } from "./extras";

/**
 * Emails the owner sends from /admin after a session: "Send sneak peek" (thank-you + Pixieset gallery to choose their
 * favorites + pay link while unpaid; kind "after_session") and "Gallery delivered" (review request + referral, + pay
 * link while unpaid). Each is one booking_emails row per booking and session time:
 * sent once; a failed send can be tried again. The row's link token opens /pay (both kinds) and /review (gallery).
 */
export const AFTER_KINDS = { afterSession: "after_session", gallery: "gallery_delivered", paymentLink: "payment_link" } as const;
export type AfterKind = (typeof AFTER_KINDS)[keyof typeof AFTER_KINDS];

/**
 * What the family still owes: the price booked (snapshot, never recalculated from today's bundles) + travel fee,
 * minus a paid deposit.
 */
export const amountDueCents = (row: Booking, paidDepositCents = 0) => Math.max(0, (row.finalPriceCents ?? row.packagePrice * 100) + (row.addonsTotalCents ?? 0) + (row.travelFeeCents ?? 0) - paidDepositCents);

/** Same, reading the booking's deposit. */
export const balanceDueCents = async (row: Booking) => amountDueCents(row, depositPaidCents(await depositOf(row.id)));

/**
 * What the booking's payment link charges next: a deposit that couldn't be taken while booking (Stripe was down)
 * while the session is still ahead, else what's still owed.
 */
export function nextCharge(row: Booking, deposit: Pick<BookingDeposit, "status" | "amountCents"> | null, now = new Date()): { kind: "deposit" | "balance"; amountCents: number } {
  if (deposit?.status === "unpaid" && row.sessionStart.getTime() > now.getTime()) return { kind: "deposit", amountCents: deposit.amountCents };
  return { kind: "balance", amountCents: amountDueCents(row, depositPaidCents(deposit)) };
}

const base = () => site.url.replace(/\/$/, "");
/** The booking's permanent payment link; the email's own token link only if the signing secret is missing. */
export const payUrl = (row: Booking, token: string) => bookingPayUrl(row.bookingReference, row.locale) ?? `${base()}${localePath("/pay", row.locale)}?t=${token}`;
export const reviewUrl = (token: string, locale: AppLocale = "en") => `${base()}${localePath("/review", locale)}?t=${token}`;

/** They already left a review: the emails stop asking (owner, Dec 17). */
async function reviewed(row: Booking): Promise<boolean> {
  const [done] = await getDb().select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, row.id)).limit(1);
  return Boolean(done);
}

/** Their review form (the booking's permanent link; a tapped star adds `r`), or none once they left a review. */
export async function reviewAskUrl(row: Booking, locale: AppLocale = row.locale): Promise<string | undefined> {
  const path = reviewLinkPath(row.bookingReference, locale);
  return path && !(await reviewed(row)) ? `${base()}${path}` : undefined;
}

/** Booking behind the link in one of these emails (null if unknown). */
export async function findByEmailLink(token: string, kinds: AfterKind[]): Promise<Booking | null> {
  if (!looksLikeCancelToken(token)) return null;
  const [hit] = await getDb()
    .select({ booking: bookings })
    .from(bookingEmails)
    .innerJoin(bookings, eq(bookings.id, bookingEmails.bookingId))
    .where(and(eq(bookingEmails.linkTokenHash, hashCancelToken(token)), inArray(bookingEmails.kind, kinds)))
    .limit(1);
  return hit?.booking ?? null;
}

export async function isPaid(bookingId: string): Promise<boolean> {
  const [p] = await getDb().select({ status: bookingPayments.status }).from(bookingPayments).where(eq(bookingPayments.bookingId, bookingId)).limit(1);
  return p?.status === "paid";
}

/** Claims the email (new row, or a failed one to try again). Throws if it was already sent or is being sent. */
async function claim(row: Booking, kind: AfterKind, tokenHash: string): Promise<string> {
  const now = new Date();
  const [claimed] = await getDb()
    .insert(bookingEmails)
    .values({ bookingId: row.id, kind, sessionStart: row.sessionStart, linkTokenHash: tokenHash })
    .onConflictDoUpdate({
      target: [bookingEmails.bookingId, bookingEmails.kind, bookingEmails.sessionStart],
      set: { status: "sending", attempts: sql`${bookingEmails.attempts} + 1`, error: null, linkTokenHash: tokenHash, updatedAt: now },
      setWhere: sql`${bookingEmails.status} = 'failed'`,
    })
    .returning({ id: bookingEmails.id });
  if (!claimed) throw new BookingError("invalid_request", "This email was already sent.");
  return claimed.id;
}

async function deliver(row: Booking, kind: AfterKind, build: (token: string, themeId: string) => Promise<{ subject: string; html: string; text: string; attachments: { filename: string; content: string; contentType: string; contentId: string }[] }>) {
  if (row.status === "cancelled") throw new BookingError("invalid_request", "This booking is cancelled.");
  const token = createCancelToken();
  const id = await claim(row, kind, token.hash);
  const db = getDb();
  try {
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const mail = await build(token.token, themeId);
    const { id: resendId } = await sendEmail({
      scope: `resend.${kind}`,
      to: row.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.attachments,
      replyTo: emailConfig().notify,
      idempotencyKey: `${kind}/${row.bookingReference}/${id}`,
      reference: row.bookingReference,
    });
    await db.update(bookingEmails).set({ status: "sent", resendId, sentAt: new Date(), updatedAt: new Date() }).where(eq(bookingEmails.id, id));
  } catch (err) {
    const code = (err instanceof EmailSendError ? err.code : "send_failed").slice(0, 120);
    log.error("after-session", "Email not sent", { reference: row.bookingReference, kind, code, error: err instanceof EmailSendError ? undefined : (err as Error) });
    await db.update(bookingEmails).set({ status: "failed", error: code, updatedAt: new Date() }).where(eq(bookingEmails.id, id)).catch(() => undefined);
    throw new BookingError("server_error", `The email wasn't sent (${code}). Please try again.`);
  }
}

const detailsOf = (row: Booking) => ({ reference: row.bookingReference, parentName: row.parentName, babyName: row.babyName, bundleName: row.packageName });

/**
 * "Send sneak peek": thank-you + the Pixieset gallery + "choose your N favorites" + a review ask (until they left one)
 * + more photos to add (photo extras).
 * The pay button is included only if the session isn't paid yet when the email is sent (e.g. no button if they
 * already paid with the payment link). `payFirst`: their photos open big, and their picks can be sent, once it's paid.
 * `two`: the gallery has a second parent (owner, Dec 27), so it says how they choose.
 */
export async function sendSneakPeekEmail(row: Booking, galleryUrl: string, favorites: string, payFirst = false, two?: { other: string; theirs: string | null }) {
  const amountCents = await balanceDueCents(row);
  const paid = await isPaid(row.id);
  // "Want more photos?" (owner, Nov 20), while extras are on and something is left to buy
  const extras = (await extrasOfferFor(row, false).catch(() => null)) ?? undefined;
  // "Loving your first look?" (owner, Dec 17)
  const review = await reviewAskUrl(row).catch(() => undefined);
  return deliver(row, AFTER_KINDS.afterSession, (token, themeId) =>
    sneakPeekEmail(detailsOf(row), { themeId, galleryUrl, favorites, amountCents, paid, payFirst, payUrl: amountCents > 0 && !paid ? payUrl(row, token) : undefined, extras, reviewUrl: review, two, locale: row.locale }),
  );
}

/** "Gallery delivered": review request (until they left one) + referral (+ the download PIN if given), and a pay button while still unpaid. */
export async function sendGalleryEmail(row: Booking, galleryUrl?: string, downloadPin?: string) {
  const amountCents = await balanceDueCents(row);
  const unpaid = amountCents > 0 && !(await isPaid(row.id));
  // "Want more photos?" here too (owner, Nov 20): extra photos bought now take their own hours
  const extras = (await extrasOfferFor(row, true).catch(() => null)) ?? undefined;
  const done = await reviewed(row).catch(() => false);
  return deliver(row, AFTER_KINDS.gallery, (token, themeId) =>
    galleryDeliveredEmail(detailsOf(row), { themeId, reviewUrl: done ? undefined : reviewUrl(token, row.locale), galleryUrl, downloadPin, pay: unpaid ? { amountCents, url: payUrl(row, token) } : null, extras, locale: row.locale }),
  );
}

/**
 * "Send the gallery email again" (owner, Dec 11: a family couldn't find it): the gallery email once more, after it
 * was sent, in the language the owner picks. Its review and pay links are the booking's permanent ones, so the first
 * email's links keep working. Counted on the same row (attempts, sent at); each send shows in the family's emails.
 */
export async function resendGalleryEmail(row: Booking, galleryUrl: string, locale: AppLocale) {
  if (row.status === "cancelled") throw new BookingError("invalid_request", "This booking is cancelled.");
  const review = reviewLinkPath(row.bookingReference, locale);
  const pay = bookingPayUrl(row.bookingReference, locale);
  if (!review || !pay) throw new BookingError("server_error", "Sending it again needs ADMIN_SESSION_SECRET.");
  const db = getDb();
  const [again] = await db
    .update(bookingEmails)
    .set({ attempts: sql`${bookingEmails.attempts} + 1`, updatedAt: new Date() })
    .where(and(eq(bookingEmails.bookingId, row.id), eq(bookingEmails.kind, AFTER_KINDS.gallery), eq(bookingEmails.sessionStart, row.sessionStart), eq(bookingEmails.status, "sent")))
    .returning({ id: bookingEmails.id, attempts: bookingEmails.attempts });
  if (!again) throw new BookingError("invalid_request", "Send the gallery email first.");
  try {
    const amountCents = await balanceDueCents(row);
    const unpaid = amountCents > 0 && !(await isPaid(row.id));
    const extras = (await extrasOfferFor({ ...row, locale }, true).catch(() => null)) ?? undefined;
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const done = await reviewed(row).catch(() => false);
    const mail = await galleryDeliveredEmail(detailsOf(row), { themeId, reviewUrl: done ? undefined : `${base()}${review}`, galleryUrl, pay: unpaid ? { amountCents, url: pay } : null, extras, locale });
    const { id: resendId } = await sendEmail({
      scope: `resend.${AFTER_KINDS.gallery}`,
      to: row.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.attachments,
      replyTo: emailConfig().notify,
      idempotencyKey: `${AFTER_KINDS.gallery}/${row.bookingReference}/${again.id}/${again.attempts}`,
      reference: row.bookingReference,
    });
    await db.update(bookingEmails).set({ resendId, sentAt: new Date(), updatedAt: new Date() }).where(eq(bookingEmails.id, again.id));
  } catch (err) {
    const code = (err instanceof EmailSendError ? err.code : "send_failed").slice(0, 120);
    log.error("after-session", "Gallery email not sent again", { reference: row.bookingReference, code, error: err instanceof EmailSendError ? undefined : (err as Error) });
    throw new BookingError("server_error", `The email wasn't sent (${code}). Please try again.`);
  }
}

/** "Email the payment link": any time (before or after the session), and as often as needed — it's always the same link. After the session it asks for a review too, until they left one. */
export async function sendPaymentLinkEmail(row: Booking) {
  if (row.status === "cancelled") throw new BookingError("invalid_request", "This booking is cancelled.");
  const next = nextCharge(row, await depositOf(row.id));
  let amountCents = next.amountCents;
  if (amountCents <= 0) throw new BookingError("invalid_request", "There's nothing to pay for this booking.");
  // paid in full, then extras were added (owner, Dec 15): the link charges just those
  const owed = next.kind === "balance" ? await extrasOwedAfterPaid(row, amountCents) : null;
  if (owed !== null) {
    if (owed <= 0) throw new BookingError("invalid_request", "This booking is already paid.");
    amountCents = owed;
  }
  const link = bookingPayUrl(row.bookingReference, row.locale);
  if (!link) throw new BookingError("server_error", "Payment links need ADMIN_SESSION_SECRET.");
  // after the session, a small "Loved your session?" too (owner, Dec 17)
  const review = row.sessionStart.getTime() <= Date.now() ? await reviewAskUrl(row).catch(() => undefined) : undefined;
  const db = getDb();
  const now = new Date();
  const [claimed] = await db
    .insert(bookingEmails)
    .values({ bookingId: row.id, kind: AFTER_KINDS.paymentLink, sessionStart: row.sessionStart })
    .onConflictDoUpdate({ target: [bookingEmails.bookingId, bookingEmails.kind, bookingEmails.sessionStart], set: { status: "sending", attempts: sql`${bookingEmails.attempts} + 1`, error: null, updatedAt: now } })
    .returning({ id: bookingEmails.id, attempts: bookingEmails.attempts });
  try {
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const mail = await paymentLinkEmail(detailsOf(row), { themeId, amountCents, payUrl: link, date: row.sessionDate, reviewUrl: review, locale: row.locale });
    const { id: resendId } = await sendEmail({
      scope: "resend.payment_link",
      to: row.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.attachments,
      replyTo: emailConfig().notify,
      idempotencyKey: `payment_link/${row.bookingReference}/${claimed.attempts}`,
      reference: row.bookingReference,
    });
    await db.update(bookingEmails).set({ status: "sent", resendId, sentAt: new Date(), updatedAt: new Date() }).where(eq(bookingEmails.id, claimed.id));
  } catch (err) {
    const code = (err instanceof EmailSendError ? err.code : "send_failed").slice(0, 120);
    log.error("after-session", "Payment link email not sent", { reference: row.bookingReference, code, error: err instanceof EmailSendError ? undefined : (err as Error) });
    await db.update(bookingEmails).set({ status: "failed", error: code, updatedAt: new Date() }).where(eq(bookingEmails.id, claimed.id)).catch(() => undefined);
    throw new BookingError("server_error", `The email wasn't sent (${code}). Please try again.`);
  }
}
