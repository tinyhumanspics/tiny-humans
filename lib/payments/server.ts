import "server-only";
import { dueDepositExpired, dueDepositPaid } from "@/lib/due-date/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { site } from "@/config/site";
import { getDb } from "@/lib/db/client";
import { bookingPayments, bookingTopups, bookings, galleries, type Booking, type BookingPayment } from "@/lib/db/schema";
import { formatLongDate } from "@/lib/booking/dates";
import { AFTER_KINDS, findByEmailLink, nextCharge } from "@/lib/booking/after-session";
import { depositOf, depositPaidCents } from "@/lib/deposit/server";
import { depositPageExpired, depositPaid } from "@/lib/deposit/flow";
import { formatMoney } from "@/lib/pricing/engine";
import { addonsFor } from "@/lib/booking/addons";
import type { AddonLine } from "@/lib/booking/extra-babies";
import { topupsPaidCents } from "@/lib/booking/extras";
import { addonCounts, topupLines, topupOwedCents } from "@/lib/booking/extras-lines";
import { bookingDeposits, type BookingDeposit } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { handleExtrasEvent } from "@/lib/photo-extras/server";
import { paidReviewQuery, verifyPayLink } from "./link";
import { BookingError } from "@/lib/booking/errors";
import { hasSecond } from "@/lib/gallery/parents";
import { fill } from "@/lib/email/messages";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { localePath } from "@/i18n/path";
import { createCheckoutSession, expireCheckoutSession, getCheckoutSession, isStripeConfigured, listCompletedCheckoutSessions, StripeError, type CheckoutSession } from "./stripe";

const isDepositPage = (s: CheckoutSession) => s.metadata?.kind === "deposit";

/**
 * Card payments, before or after the session. The booking's payment link (/pay?b=…&s=…, see ./link; older emails:
 * /pay?t=…) sends the family to a Stripe Checkout page for exactly the booked amount (a Checkout page lives 24 h at
 * most, so a fresh one is made when needed; an unexpired one is reused). "Paid" comes from the Stripe webhook, or from
 * checking the last page when the family opens the link again.
 */
export type PayOutcome = { redirect: string } | { status: "already" | "nothing" | "invalid" | "error" };
// The pay link can also take a deposit that Stripe couldn't take while booking (see nextCharge): its page is a
// "deposit" page, so the webhook records it on booking_deposits, never as the session's payment.

const statusUrl = (s: string, locale: Booking["locale"] = "en") => `${site.url.replace(/\/$/, "")}${localePath("/pay/status", locale)}?s=${s}`;

/**
 * An open Stripe page can be used again only for the same payer: once a gallery has two parents, a page opened before
 * has the first one's email on it (owner, Dec 27). That one is closed, so nobody pays twice.
 */
async function samePayer(last: CheckoutSession, email?: string): Promise<boolean> {
  if (last.customer_email === undefined || (last.customer_email ?? "").toLowerCase() === (email ?? "").toLowerCase()) return true;
  await expireCheckoutSession(last.id).catch(() => null);
  return false;
}

/**
 * Back from Stripe. Paid: after the session, the page asks for a review too (owner, Dec 17). Paid or not, while their
 * gallery is open to them it has a button back to their photos (owner, Dec 26).
 */
async function backUrls(row: Booking, now: Date): Promise<{ successUrl: string; cancelUrl: string; customerEmail?: string }> {
  const review = row.sessionStart.getTime() <= now.getTime() ? paidReviewQuery(row.bookingReference) : null;
  const [open] = await getDb().select().from(galleries).where(and(eq(galleries.bookingId, row.id), inArray(galleries.stage, ["peek", "editing", "final"]))).limit(1);
  const g = open ? "&g=1" : "";
  // two parents (owner, Dec 27): either can pay, so Stripe asks for the payer's own email (never shows the other's)
  const two = Boolean(open && hasSecond(open));
  return { successUrl: `${statusUrl("paid", row.locale)}${review && !two ? `&${review}` : ""}${g}`, cancelUrl: `${statusUrl("cancelled", row.locale)}${g}`, customerEmail: two ? undefined : row.email };
}
/** Same Checkout page for repeated clicks (or link scanners) within 10 minutes. */
const WINDOW_MS = 10 * 60_000;

export async function markPaid(bookingId: string, session: CheckoutSession): Promise<void> {
  const now = new Date();
  const values = { status: "paid", paidAt: now, stripeSessionId: session.id, stripePaymentIntent: session.payment_intent, updatedAt: now };
  // the add-ons kept with the page are only this payment's when it's the same page (an older tab paid: not known)
  const addons = sql`case when ${bookingPayments.stripeSessionId} = ${session.id} then ${bookingPayments.addons} else null end`;
  await getDb()
    .insert(bookingPayments)
    .values({ bookingId, amountCents: session.amount_total ?? 0, ...values })
    .onConflictDoUpdate({ target: bookingPayments.bookingId, set: { ...values, addons, amountCents: session.amount_total ?? sql`${bookingPayments.amountCents}` } });
}

/** The booking behind a payment link: the signed booking link, or a token from an after-session/gallery email. */
export async function bookingForPayLink(q: { reference?: string | null; signature?: string | null; token?: string | null }): Promise<Booking | null> {
  if (q.reference && q.signature) {
    if (!verifyPayLink(q.reference, q.signature)) return null;
    const [row] = await getDb().select().from(bookings).where(eq(bookings.bookingReference, q.reference)).limit(1);
    return row ?? null;
  }
  return q.token ? findByEmailLink(q.token, [AFTER_KINDS.afterSession, AFTER_KINDS.gallery]) : null;
}

export async function openPayment(row: Booking | null, now = new Date()): Promise<PayOutcome> {
  // a pending booking isn't booked yet: its own deposit page is the way to pay
  if (!row || row.status === "cancelled" || row.status === "pending") return { status: "invalid" };
  const deposit = await depositOf(row.id);
  const next = nextCharge(row, deposit, now);
  if (next.amountCents <= 0) return { status: "nothing" };
  if (!isStripeConfigured()) {
    log.error("payments", "Pay link opened but STRIPE_SECRET_KEY is not set", { reference: row.bookingReference });
    return { status: "error" };
  }
  if (next.kind === "deposit" && deposit) return openDepositPayment(row, deposit, now);
  const amount = next.amountCents;
  const messages = row.locale === "es" ? es : en;
  const db = getDb();
  const [payment] = await db.select().from(bookingPayments).where(eq(bookingPayments.bookingId, row.id)).limit(1);
  // paid in full, then extras were added (owner, Dec 15): the same link charges just those
  if (payment?.status === "paid") return openTopup(row, payment, amount, now);
  try {
    const back = await backUrls(row, now);
    if (payment?.stripeSessionId) {
      const last = await getCheckoutSession(payment.stripeSessionId);
      if (last.payment_status === "paid") {
        await markPaid(row.id, last);
        return { status: "already" };
      }
      if (last.status === "open" && last.url && last.amount_total === amount && last.expires_at * 1000 > now.getTime() + WINDOW_MS && (await samePayer(last, back.customerEmail))) return { redirect: last.url };
    }
    // Full-price add-on/travel lines stay separate when the paid deposit still leaves part of the bundle to charge.
    const addonsCents = row.addonsTotalCents ?? 0;
    const travelCents = row.travelFeeCents ?? 0;
    const paidDeposit = depositPaidCents(deposit);
    // one line per add-on (twins/triplets, extra family members); bookings without saved lines keep one add-on line
    const saved = addonsCents > 0 ? ((await addonsFor([row.id])).get(row.id) ?? []) : [];
    const perLine = saved.length > 0 && saved.reduce((sum, a) => sum + a.totalCents, 0) === addonsCents;
    const extraLines = [
      ...(perLine
        ? saved.map((a) => ({ name: stripeLineName(a, messages), amountCents: a.totalCents }))
        : addonsCents > 0 ? [{ name: messages.deposit.stripe.extraBabies, amountCents: addonsCents }] : []),
      ...(travelCents > 0 ? [{ name: fill(messages.bookingFlow.details.travel.stripeLine, { miles: String(row.travelMiles ?? "") }), amountCents: travelCents }] : []),
    ];
    const extrasCents = extraLines.reduce((sum, line) => sum + line.amountCents, 0);
    // what this page charges for add-ons, so extras added after it's paid get their own lines (owner, Dec 15)
    const addons = perLine ? addonCounts(saved) : addonsCents > 0 ? null : {};
    const split = extrasCents > 0 && amount - extrasCents > 0;
    const session = await createCheckoutSession({
      amountCents: split ? amount - extrasCents : amount,
      extraLines: split ? extraLines : undefined,
      productName: paidDeposit ? fill(messages.deposit.stripe.balanceProduct, { bundle: row.packageName, deposit: formatMoney(paidDeposit) }) : `Tiny Humans · ${row.packageName}`,
      description: fill(messages.deposit.stripe.balanceDescription, { reference: row.bookingReference, date: formatLongDate(row.sessionDate, row.locale) }),
      reference: row.bookingReference,
      bookingId: row.id,
      ...back,
      idempotencyKey: `checkout/${row.id}/${amount}/${back.customerEmail ? "" : "two/"}${Math.floor(now.getTime() / WINDOW_MS)}`,
      kind: "balance",
    });
    await db
      .insert(bookingPayments)
      .values({ bookingId: row.id, amountCents: amount, status: "open", stripeSessionId: session.id, addons, updatedAt: now })
      .onConflictDoUpdate({ target: bookingPayments.bookingId, set: { amountCents: amount, stripeSessionId: session.id, addons, updatedAt: now }, setWhere: sql`${bookingPayments.status} <> 'paid'` });
    if (!session.url) throw new Error("Stripe returned no payment page URL");
    log.info("payments", "Payment page opened", { reference: row.bookingReference });
    return { redirect: session.url };
  } catch (err) {
    log.error("payments", "Could not open the payment page", { reference: row.bookingReference, error: err as Error });
    return { status: "error" };
  }
}

/** An add-on line's name on the Stripe page, in the family's language. */
function stripeLineName(a: AddonLine, messages: typeof en): string {
  const m = messages.deposit.stripe;
  if (a.kind === "film") return m.filmAddon;
  if (a.kind === "extra_person") return m.extraPeople;
  if (a.kind === "extra_look") return fill(m.extraLooks, { count: String(a.quantity) });
  if (a.kind === "extra_photo") return fill(m.extraPhotos, { count: String(a.quantity) });
  if (a.kind === "bw_photo") return fill(m.bwPhotos, { count: String(a.quantity) });
  return m.extraBabies;
}

/**
 * The pay link of a booking already paid in full when extras were added after (owner, Dec 15): a page for just what
 * was added, one line per add-on ("Extra looks × 1", "Extra photos × 2") so the receipt says what it's for. Each one
 * is a booking_topups row, so the first payment stays as it was.
 */
async function openTopup(row: Booking, payment: BookingPayment, dueCents: number, now: Date): Promise<PayOutcome> {
  const db = getDb();
  const owedNow = async () => topupOwedCents({ dueCents, paidCents: payment.amountCents, topupsPaidCents: await topupsPaidCents(row.id) });
  let owed = await owedNow();
  if (owed <= 0) return { status: "already" };
  const messages = row.locale === "es" ? es : en;
  try {
    const back = await backUrls(row, now);
    const [open] = await db.select().from(bookingTopups).where(and(eq(bookingTopups.bookingId, row.id), eq(bookingTopups.status, "open"))).orderBy(desc(bookingTopups.createdAt)).limit(1);
    if (open) {
      const last = await getCheckoutSession(open.stripeSessionId);
      if (last.payment_status === "paid") {
        await markTopupPaid(row.id, last);
        owed = await owedNow();
        if (owed <= 0) return { status: "already" };
      } else if (last.status === "open" && last.url && last.amount_total === owed && last.expires_at * 1000 > now.getTime() + WINDOW_MS && (await samePayer(last, back.customerEmail))) return { redirect: last.url };
    }
    const [lines, paid] = await Promise.all([
      addonsFor([row.id]).then((all) => all.get(row.id) ?? []),
      db.select({ addons: bookingTopups.addons }).from(bookingTopups).where(and(eq(bookingTopups.bookingId, row.id), eq(bookingTopups.status, "paid"))),
    ]);
    const items = topupLines(lines, payment.addons, paid.map((t) => t.addons), owed);
    const [first, ...rest] = items ?? [];
    const session = await createCheckoutSession({
      amountCents: first ? first.totalCents : owed,
      extraLines: rest.length ? rest.map((a) => ({ name: stripeLineName(a, messages), amountCents: a.totalCents })) : undefined,
      productName: first ? stripeLineName(first, messages) : fill(messages.deposit.stripe.topupProduct, { bundle: row.packageName }),
      description: fill(messages.deposit.stripe.balanceDescription, { reference: row.bookingReference, date: formatLongDate(row.sessionDate, row.locale) }),
      reference: row.bookingReference,
      bookingId: row.id,
      ...back,
      idempotencyKey: `topup/${row.id}/${owed}/${items ? "lines" : "one"}/${back.customerEmail ? "" : "two/"}${Math.floor(now.getTime() / WINDOW_MS)}`,
      kind: "topup",
    });
    await db.insert(bookingTopups).values({ bookingId: row.id, amountCents: owed, status: "open", stripeSessionId: session.id, addons: items ? addonCounts(items) : null }).onConflictDoNothing();
    if (!session.url) throw new Error("Stripe returned no payment page URL");
    log.info("payments", "Extras payment page opened", { reference: row.bookingReference });
    return { redirect: session.url };
  } catch (err) {
    log.error("payments", "Could not open the extras payment page", { reference: row.bookingReference, error: err as Error });
    return { status: "error" };
  }
}

/** A paid extras page: its row (made if the page's row was never saved), once per Stripe page. */
export async function markTopupPaid(bookingId: string, session: CheckoutSession): Promise<void> {
  const now = new Date();
  const values = { status: "paid", paidAt: now, stripePaymentIntent: session.payment_intent, amountCents: session.amount_total ?? 0, updatedAt: now };
  await getDb()
    .insert(bookingTopups)
    .values({ bookingId, stripeSessionId: session.id, ...values })
    .onConflictDoUpdate({ target: bookingTopups.stripeSessionId, set: values, setWhere: sql`${bookingTopups.status} <> 'paid'` });
}

/** The payment link of a booking whose deposit Stripe couldn't take while booking: a page for the deposit first. */
async function openDepositPayment(row: Booking, deposit: BookingDeposit, now: Date): Promise<PayOutcome> {
  const messages = row.locale === "es" ? es : en;
  try {
    if (deposit.stripeSessionId) {
      const last = await getCheckoutSession(deposit.stripeSessionId);
      if (last.payment_status === "paid") {
        await depositPaid(row.id, last);
        return { status: "already" };
      }
      if (last.status === "open" && last.url && last.expires_at * 1000 > now.getTime() + WINDOW_MS) return { redirect: last.url };
    }
    const total = (row.finalPriceCents ?? row.packagePrice * 100) + (row.addonsTotalCents ?? 0) + (row.travelFeeCents ?? 0);
    const session = await createCheckoutSession({
      amountCents: deposit.amountCents,
      productName: fill(messages.deposit.stripe.product, { bundle: row.packageName }),
      description: fill(messages.deposit.stripe.linkDescription, { reference: row.bookingReference, date: formatLongDate(row.sessionDate, row.locale), total: formatMoney(total) }),
      customerEmail: row.email,
      reference: row.bookingReference,
      bookingId: row.id,
      successUrl: statusUrl("deposit", row.locale),
      cancelUrl: statusUrl("cancelled", row.locale),
      idempotencyKey: `deposit-link/${row.id}/${Math.floor(now.getTime() / WINDOW_MS)}`,
      kind: "deposit",
    });
    await getDb().update(bookingDeposits).set({ stripeSessionId: session.id, updatedAt: now }).where(eq(bookingDeposits.bookingId, row.id));
    if (!session.url) throw new Error("Stripe returned no payment page URL");
    log.info("payments", "Deposit page opened from the payment link", { reference: row.bookingReference });
    return { redirect: session.url };
  } catch (err) {
    log.error("payments", "Could not open the deposit page", { reference: row.bookingReference, error: err as Error });
    return { status: "error" };
  }
}

/** "Check with Stripe" on a booking paid in full: its unpaid extras pages (owner, Dec 15), if any. */
async function checkTopupsWithStripe(row: Booking): Promise<void> {
  const open = await getDb().select().from(bookingTopups).where(and(eq(bookingTopups.bookingId, row.id), eq(bookingTopups.status, "open")));
  if (!open.length) return;
  if (!isStripeConfigured()) throw new BookingError("invalid_request", "Stripe isn't connected (STRIPE_SECRET_KEY is missing in Vercel).");
  try {
    for (const t of open) {
      const last = await getCheckoutSession(t.stripeSessionId);
      if (last.payment_status === "paid") {
        await markTopupPaid(row.id, last);
        log.info("payments", "Extras payment found with Check with Stripe", { reference: row.bookingReference });
      }
    }
  } catch (err) {
    log.error("payments", "Check with Stripe failed", { reference: row.bookingReference, error: err as Error });
    throw new BookingError("server_error", err instanceof StripeError ? `Stripe didn't answer (${err.code}). Please try again.` : "Couldn't check with Stripe. Please try again.");
  }
}

/**
 * Owner's "Check with Stripe" (a backup for a missed webhook): the booking's last Checkout page, then every completed
 * Checkout page paid with the family's email, matched by the booking id in its metadata. Records a payment it finds.
 */
export async function checkPaymentWithStripe(row: Booking): Promise<void> {
  const [[payment], deposit] = await Promise.all([getDb().select().from(bookingPayments).where(eq(bookingPayments.bookingId, row.id)).limit(1), depositOf(row.id)]);
  const depositWaiting = deposit?.status === "pending" || deposit?.status === "unpaid";
  if (payment?.status === "paid" && !depositWaiting) return checkTopupsWithStripe(row);
  if (!isStripeConfigured()) throw new BookingError("invalid_request", "Stripe isn't connected (STRIPE_SECRET_KEY is missing in Vercel).");
  try {
    // the saved pages are only a shortcut: if Stripe can't return them, the email search below still runs
    let completed: CheckoutSession[] | null = null;
    const paidPage = async (savedId: string | null | undefined, wantDeposit: boolean) => {
      const last = savedId ? await getCheckoutSession(savedId).catch(() => null) : null;
      if (last?.payment_status === "paid") return last;
      completed ??= (await listCompletedCheckoutSessions(row.email)).data;
      return completed.find((s) => s.metadata?.booking_id === row.id && s.payment_status === "paid" && isDepositPage(s) === wantDeposit);
    };
    if (depositWaiting) {
      const paid = await paidPage(deposit.stripeSessionId, true);
      if (paid) {
        await depositPaid(row.id, paid);
        log.info("payments", "Deposit found with Check with Stripe", { reference: row.bookingReference });
      }
    }
    if (payment?.status !== "paid") {
      const paid = await paidPage(payment?.stripeSessionId, false);
      if (paid) {
        await markPaid(row.id, paid);
        log.info("payments", "Payment found with Check with Stripe", { reference: row.bookingReference });
      }
    }
  } catch (err) {
    log.error("payments", "Check with Stripe failed", { reference: row.bookingReference, error: err as Error });
    throw new BookingError("server_error", err instanceof StripeError ? `Stripe didn't answer (${err.code}). Please try again.` : "Couldn't check with Stripe. Please try again.");
  }
}

/**
 * Stripe webhook (safe to receive twice). A finished payment page marks the booking paid; a deposit page (metadata
 * kind "deposit") records the deposit and confirms a pending booking, and an expired deposit page frees its time; a
 * photo extras page (kind "photo_extras") marks its order paid.
 * Throws (→ 500, Stripe delivers it again later) when a paid booking couldn't be confirmed yet.
 */
export async function handleStripeEvent(event: { type?: string; data?: { object?: CheckoutSession } }): Promise<void> {
  const session = event.data?.object;
  const bookingId = session?.metadata?.booking_id;
  if (!session || !bookingId) return;
  // photo extras after the session (owner, Nov 20): their own orders, never the session payment or the deposit
  if (session.metadata?.kind === "photo_extras") return handleExtrasEvent(event);
  // extras added after the booking was paid in full (owner, Dec 15): never the session payment itself
  if (session.metadata?.kind === "topup") {
    if ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") && session.payment_status === "paid") await markTopupPaid(bookingId, session);
    return;
  }
  // "Not born yet" deposits: the id is the due-date reservation's, never a booking's
  if (session.metadata?.kind === "due_deposit") {
    if (event.type === "checkout.session.expired") await dueDepositExpired(bookingId);
    else if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") await dueDepositPaid(bookingId, session);
    return;
  }
  if (event.type === "checkout.session.expired") {
    if (isDepositPage(session)) await depositPageExpired(bookingId, session);
    return;
  }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return;
  if (session.payment_status !== "paid") return;
  if (isDepositPage(session)) {
    if ((await depositPaid(bookingId, session)) === "failed") throw new Error("Deposit paid, but the booking isn't confirmed yet");
    return;
  }
  const [row] = await getDb().select({ id: bookings.id, reference: bookings.bookingReference }).from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!row) {
    log.warn("payments", "Paid session for an unknown booking", { reference: session.client_reference_id ?? undefined });
    return;
  }
  await markPaid(row.id, session);
  log.info("payments", "Booking paid", { reference: row.reference });
}
