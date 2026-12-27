import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { bookingEmails, bookings, galleries, photoExtraOrders, photoExtrasSettings, type Booking, type PhotoExtraOrder } from "@/lib/db/schema";
import { photosLabelOf, termsFor } from "@/lib/booking/terms";
import { extrasUrl, verifyExtrasLink } from "@/lib/payments/link";
import { createCheckoutSession, expireCheckoutSession, getCheckoutSession, isStripeConfigured, type CheckoutSession } from "@/lib/payments/stripe";
import { formatMoney } from "@/lib/pricing/engine";
import { fill } from "@/lib/email/messages";
import { log } from "@/lib/log";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { sendExtrasPaidEmails } from "./emails";
import { extrasLinkEmail } from "@/emails/ExtrasLink";
import { BookingError } from "@/lib/booking/errors";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { getSiteSettings } from "@/lib/settings/server";
import { lineName } from "./format";
import { boughtFrom, deliveries, lineSentAt, NO_PURCHASES, priceOrder, whatsLeft, type GallerySends, type PriceError } from "./math";
import type { EmailExtras } from "@/emails/components/ExtrasOffer";
import type { AppLocale } from "@/i18n/config";
import { firstNameOf, hasSecond, type Who } from "@/lib/gallery/parents";
import type { ExtraLine, ExtrasChoice, ExtrasSettings, ExtrasView, LeadExtrasOrder } from "./types";

/**
 * Photo extras after the session (owner, Nov 20). The sneak-peek email links a signed page (/extras?b=…&s=…) where
 * the family picks extra edited photos, the full gallery and/or the unedited files and pays on Stripe; the webhook
 * marks the order paid, and the family and the studio get an email. Prices come from /admin → Pricing and are copied
 * into each order.
 */

// ---------- settings ----------

/** The owner's extras settings, or null when not saved (or the table is missing): no extras offered. */
export async function getExtrasSettings(): Promise<ExtrasSettings | null> {
  if (!isDatabaseConfigured()) return null;
  try {
    const [row] = await getDb().select().from(photoExtrasSettings).where(eq(photoExtrasSettings.id, 1)).limit(1);
    if (!row) return null;
    const { id: _id, updatedAt: _u, ...settings } = row;
    return settings;
  } catch (err) {
    if (!isMissingTable(err)) log.error("photo-extras", "Could not load the extras settings (no extras offered)", { error: err as Error });
    return null;
  }
}

export async function saveExtrasSettings(s: ExtrasSettings): Promise<void> {
  const values = { ...s, updatedAt: new Date() };
  await getDb().insert(photoExtrasSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: photoExtrasSettings.id, set: values });
}

// ---------- orders ----------

const linesOf = (o: PhotoExtraOrder) => o.lines as ExtraLine[];

async function ordersOf(bookingId: string): Promise<PhotoExtraOrder[]> {
  return getDb().select().from(photoExtraOrders).where(eq(photoExtraOrders.bookingId, bookingId)).orderBy(desc(photoExtraOrders.createdAt));
}

const boughtOf = (orders: PhotoExtraOrder[]) => boughtFrom(orders.filter((o) => o.status === "paid").map((o) => ({ lines: linesOf(o) })));

/** Every booking's orders, newest first, for /admin → Leads (empty before migration 0045). */
export async function extrasForBookings(ids: string[]): Promise<Map<string, LeadExtrasOrder[]>> {
  const out = new Map<string, LeadExtrasOrder[]>();
  if (!ids.length) return out;
  try {
    const rows = await getDb().select().from(photoExtraOrders).where(inArray(photoExtraOrders.bookingId, ids)).orderBy(desc(photoExtraOrders.createdAt));
    for (const o of rows) {
      out.set(o.bookingId, [
        ...(out.get(o.bookingId) ?? []),
        { id: o.id, lines: linesOf(o), creditCents: o.creditCents, totalCents: o.totalCents, note: o.note, status: o.status as LeadExtrasOrder["status"], createdAt: o.createdAt.toISOString(), paidAt: o.paidAt?.toISOString() ?? null, deliveredAt: o.deliveredAt?.toISOString() ?? null },
      ]);
    }
  } catch (err) {
    if (!isMissingTable(err)) log.error("photo-extras", "Could not load extras orders", { error: err as Error });
  }
  return out;
}

/** /admin → Leads "Delivered" tick: saves when (or clears it). Sends nothing. */
export async function setExtrasDelivered(bookingId: string, orderId: string, delivered: boolean): Promise<boolean> {
  const rows = await getDb()
    .update(photoExtraOrders)
    .set({ deliveredAt: delivered ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(photoExtraOrders.id, orderId), eq(photoExtraOrders.bookingId, bookingId), eq(photoExtraOrders.status, "paid")))
    .returning({ id: photoExtraOrders.id });
  return rows.length > 0;
}

/**
 * After a send from their gallery screen (owner, Dec 20): ticks Delivered on each paid order whose every line has
 * gone out (lineSentAt). An order the owner ticked or unticked by hand is left as it is once delivered.
 */
export async function markSentOrders(bookingId: string, sends: GallerySends): Promise<void> {
  const done = (await ordersOf(bookingId)).filter((o) => o.status === "paid" && !o.deliveredAt && o.paidAt && linesOf(o).every((l) => lineSentAt(l.kind, o.paidAt!, sends)));
  if (!done.length) return;
  const now = new Date();
  await getDb()
    .update(photoExtraOrders)
    .set({ deliveredAt: now, updatedAt: now })
    .where(inArray(photoExtraOrders.id, done.map((o) => o.id)));
}

// ---------- the page ----------

/**
 * Emails that offer the extras page and open it for `openDays`: the sneak peek, the finished gallery, and the link the
 * owner emails from /admin → Leads (owner, Nov 28: a family who asked by text).
 */
export const EXTRAS_OFFER_KINDS = ["after_session", "gallery_delivered", "extras_link"] as const;

/** The page's last open day (YYYY-MM-DD, Miami) from the emails that offered it, or from the session if none yet. */
export function extrasOpenUntil(sessionStart: Date, emails: { kind: string; status: string; sentAt: Date | null }[], openDays: number): string {
  const times = emails.filter((e) => e.status === "sent" && (EXTRAS_OFFER_KINDS as readonly string[]).includes(e.kind)).map((e) => e.sentAt?.getTime() ?? 0).filter(Boolean);
  const from = times.length ? Math.max(...times) : sessionStart.getTime();
  return new Date(from + openDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

/** The after-session emails sent (sneak peek, finished gallery): when the page opened, and whether the gallery is out. */
async function afterEmails(row: Booking): Promise<{ lastOffer: Date | null; galleryDelivered: boolean }> {
  const sent = await getDb()
    .select({ kind: bookingEmails.kind, sentAt: bookingEmails.sentAt })
    .from(bookingEmails)
    .where(and(eq(bookingEmails.bookingId, row.id), inArray(bookingEmails.kind, [...EXTRAS_OFFER_KINDS]), eq(bookingEmails.status, "sent")));
  const times = sent.map((e) => e.sentAt?.getTime() ?? 0).filter(Boolean);
  return { lastOffer: times.length ? new Date(Math.max(...times)) : null, galleryDelivered: sent.some((e) => e.kind === "gallery_delivered") };
}

/**
 * The page stays open `openDays` after the last email that offered it (the sneak peek or the finished gallery), or
 * after the session if neither was sent yet.
 */
const isOpen = (row: Booking, s: ExtrasSettings, sent: { lastOffer: Date | null }, now: Date) =>
  s.enabled && now.getTime() <= (sent.lastOffer ?? row.sessionStart).getTime() + s.openDays * 86_400_000;

async function bookingForLink(reference: unknown, signature: unknown, who: Who): Promise<{ row: Booking; buyer: Buyer } | null> {
  if (typeof reference !== "string" || typeof signature !== "string" || !verifyExtrasLink(reference, signature, who)) return null;
  const [row] = await getDb().select().from(bookings).where(eq(bookings.bookingReference, reference)).limit(1);
  if (!row || (row.status !== "confirmed" && row.status !== "rescheduled")) return null;
  const buyer = await buyerFor(row, who);
  // a second parent the owner took off: their old link stops working, it never becomes the first one's
  return buyer.who === who ? { row, buyer } : null;
}

type Buyer = { who: Who; name: string; email: string };

/**
 * Who buys (owner, Dec 27): the second parent from their own link (p=2) while the gallery has one, else who booked.
 * Their page says their name, Stripe and the thank-you use their email, and the photos are theirs to choose.
 */
async function buyerFor(row: Booking, who: Who): Promise<Buyer> {
  const [g] = who === "second" ? await getDb().select().from(galleries).where(eq(galleries.bookingId, row.id)).limit(1) : [];
  return g && hasSecond(g) ? { who: "second", name: g.secondName, email: g.secondEmail } : { who: "first", name: row.parentName, email: row.email };
}

/** The newest paid order still waiting to be found after Stripe (the webhook may be a few seconds behind). */
async function confirmWithStripe(order: PhotoExtraOrder | undefined): Promise<void> {
  if (!order?.stripeSessionId || order.status !== "open" || !isStripeConfigured()) return;
  const session = await getCheckoutSession(order.stripeSessionId).catch(() => null);
  if (session?.payment_status === "paid") await markExtrasPaid(order.id, session);
}

/** Their gallery is open, with the sneak peek in it: that's where they choose the extra photos they bought. */
async function choosesInGallery(bookingId: string): Promise<boolean> {
  const [g] = await getDb().select({ stage: galleries.stage, finalOnly: galleries.finalOnly }).from(galleries).where(eq(galleries.bookingId, bookingId)).limit(1);
  return Boolean(g && !g.finalOnly && ["peek", "editing", "final"].includes(g.stage));
}

/** GET /api/extras: what the page shows. `paid`: back from Stripe (the thank-you, once the payment is in). `second`: the second parent's link. */
export async function extrasView(reference: unknown, signature: unknown, paid: boolean, second = false, now = new Date()): Promise<ExtrasView> {
  const link = await bookingForLink(reference, signature, second ? "second" : "first");
  if (!link) return { state: "invalid" };
  const { row, buyer } = link;
  const [settings, sent] = await Promise.all([getExtrasSettings(), afterEmails(row)]);
  if (!settings || !isOpen(row, settings, sent, now)) return { state: "closed" };
  if (paid) await confirmWithStripe((await ordersOf(row.id)).find((o) => o.status === "open"));
  const orders = await ordersOf(row.id);
  const left = whatsLeft(settings, boughtOf(orders));
  const newestPaid = orders.find((o) => o.status === "paid" && o.buyer === buyer.who);
  const [terms] = await termsFor([row.id]);
  return {
    state: paid && newestPaid ? "paid" : left.nothingLeft ? "nothing" : "open",
    firstName: firstNameOf(buyer.name),
    bundleName: row.packageName,
    included: photosLabelOf(row, terms),
    prices: { extraPhotoCents: settings.extraPhotoCents, maxExtras: settings.maxExtras, fullGalleryCents: settings.fullGalleryCents, rawFilesCents: settings.rawFilesCents },
    left,
    delivery: deliveries(settings, sent.galleryDelivered),
    ...(paid && newestPaid
      ? {
          paidOrder: { lines: linesOf(newestPaid), creditCents: newestPaid.creditCents, totalCents: newestPaid.totalCents },
          chooseInGallery: linesOf(newestPaid).some((l) => l.kind === "extra_photos") && (await choosesInGallery(row.id)),
        }
      : {}),
  };
}

export type CheckoutOutcome = { url: string } | { error: "invalid" | "closed" | "stripe" | PriceError };

/** The gallery's "Want more photos?" (owner, Dec 20): their extras page, while it's open and has something left to buy. */
export async function galleryExtrasUrl(row: Booking, locale: AppLocale, who: Who = "first", now = new Date()): Promise<string | null> {
  const url = extrasUrl(row.bookingReference, locale, who);
  if (!url) return null;
  const [settings, sent] = await Promise.all([getExtrasSettings(), afterEmails(row)]);
  if (!settings || !isOpen(row, settings, sent, now)) return null;
  return whatsLeft(settings, boughtOf(await ordersOf(row.id))).nothingLeft ? null : url;
}

/**
 * POST /api/extras: prices the choice again on the server (prices, the cap, the credit, what's already bought), saves
 * it on the booking's open order (one per booking, reused) and opens a Stripe page for it.
 */
export async function startExtrasCheckout(reference: unknown, signature: unknown, choice: ExtrasChoice, note: string, second = false, now = new Date()): Promise<CheckoutOutcome> {
  const link = await bookingForLink(reference, signature, second ? "second" : "first");
  if (!link) return { error: "invalid" };
  const { row, buyer } = link;
  const [settings, sent] = await Promise.all([getExtrasSettings(), afterEmails(row)]);
  if (!settings || !isOpen(row, settings, sent, now)) return { error: "closed" };
  if (!isStripeConfigured()) {
    log.error("photo-extras", "Extras checkout opened but STRIPE_SECRET_KEY is not set", { reference: row.bookingReference });
    return { error: "stripe" };
  }
  await confirmWithStripe((await ordersOf(row.id)).find((o) => o.status === "open"));
  const orders = await ordersOf(row.id);
  // extra photos come with the finished gallery until it's delivered; after that they take their own hours (owner, Nov 20)
  const priced = priceOrder(settings, boughtOf(orders), choice, sent.galleryDelivered);
  if ("error" in priced) return priced;
  const db = getDb();
  const values = { lines: priced.lines, creditCents: priced.creditCents, totalCents: priced.totalCents, note: note.trim().slice(0, 500) || null, buyer: buyer.who, updatedAt: now };
  const open = orders.find((o) => o.status === "open");
  // the other parent's page for this same order: close it, so it can't be paid with the wrong photos on it
  if (open?.stripeSessionId && open.buyer !== buyer.who) await expireCheckoutSession(open.stripeSessionId).catch(() => null);
  const [order] = open
    ? await db.update(photoExtraOrders).set(values).where(and(eq(photoExtraOrders.id, open.id), eq(photoExtraOrders.status, "open"))).returning()
    : await db.insert(photoExtraOrders).values({ bookingId: row.id, ...values }).onConflictDoNothing().returning();
  if (!order) return { error: "stripe" }; // another tab changed it a moment ago
  const m = row.locale === "es" ? es : en;
  const back = extrasUrl(row.bookingReference, row.locale, buyer.who);
  if (!back) return { error: "stripe" };
  try {
    const names = priced.lines.map((l) =>
      l.kind === "full_gallery" && priced.creditCents > 0 ? fill(m.extras.stripe.creditLine, { name: lineName(l, m.extras), amount: formatMoney(priced.creditCents) }) : lineName(l, m.extras),
    );
    const amounts = priced.lines.map((l) => (l.kind === "full_gallery" ? l.totalCents - priced.creditCents : l.totalCents));
    const session = await createCheckoutSession({
      amountCents: amounts[0],
      productName: names[0],
      description: fill(m.extras.stripe.description, { reference: row.bookingReference }),
      extraLines: names.slice(1).map((name, i) => ({ name, amountCents: amounts[i + 1] })),
      customerEmail: buyer.email,
      reference: row.bookingReference,
      bookingId: row.id,
      successUrl: `${back}&paid=1`,
      cancelUrl: back,
      idempotencyKey: `extras/${order.id}/${buyer.who}/${priced.totalCents}/${priced.lines.map((l) => `${l.kind}${l.quantity}`).join("-")}/${Math.floor(now.getTime() / 600_000)}`,
      kind: "photo_extras",
      metadata: { order_id: order.id },
    });
    await db.update(photoExtraOrders).set({ stripeSessionId: session.id, updatedAt: new Date() }).where(eq(photoExtraOrders.id, order.id));
    if (!session.url) throw new Error("Stripe returned no payment page URL");
    log.info("photo-extras", "Extras payment page opened", { reference: row.bookingReference });
    return { url: session.url };
  } catch (err) {
    log.error("photo-extras", "Could not open the extras payment page", { reference: row.bookingReference, error: err as Error });
    return { error: "stripe" };
  }
}

// ---------- paid ----------

/** Marks an order paid (safe to call twice: only the first call sends the family's thank-you and the studio's notice). */
export async function markExtrasPaid(orderId: string, session: CheckoutSession): Promise<void> {
  const now = new Date();
  const [order] = await getDb()
    .update(photoExtraOrders)
    .set({ status: "paid", paidAt: now, stripeSessionId: session.id, stripePaymentIntent: session.payment_intent, updatedAt: now })
    .where(and(eq(photoExtraOrders.id, orderId), eq(photoExtraOrders.status, "open")))
    .returning();
  if (!order) return;
  if (session.amount_total !== null && session.amount_total !== order.totalCents) log.warn("photo-extras", "Paid amount differs from the order total", { order: order.id });
  const [row] = await getDb().select().from(bookings).where(eq(bookings.id, order.bookingId)).limit(1);
  log.info("photo-extras", "Photo extras paid", { reference: row?.bookingReference });
  if (row) await sendExtrasPaidEmails(row, order, await buyerFor(row, order.buyer)).catch((err) => log.error("photo-extras", "Extras emails not sent", { reference: row.bookingReference, error: err as Error }));
}

/** Stripe webhook, metadata kind "photo_extras". An expired page leaves the order open (the page reuses it). */
export async function handleExtrasEvent(event: { type?: string; data?: { object?: CheckoutSession } }): Promise<void> {
  const session = event.data?.object;
  const orderId = session?.metadata?.order_id;
  if (!session || !orderId) return;
  if ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") && session.payment_status === "paid") await markExtrasPaid(orderId, session);
}

// ---------- the sneak-peek email ----------

/**
 * What the sneak-peek and finished-gallery emails offer (owner, Nov 20): null when extras are off or nothing is left
 * to buy. `galleryDelivered`: the gallery email (extra photos then take their own hours, not "with your gallery").
 */
export async function extrasOfferFor(row: Booking, galleryDelivered: boolean, who: Who = "first"): Promise<EmailExtras | null> {
  const settings = await getExtrasSettings();
  const url = extrasUrl(row.bookingReference, row.locale, who);
  if (!settings?.enabled || !url) return null;
  const left = whatsLeft(settings, await ordersOf(row.id).then(boughtOf).catch(() => NO_PURCHASES));
  return left.nothingLeft ? null : { url, left, prices: settings, delivery: deliveries(settings, galleryDelivered) };
}

/**
 * /admin → Leads "Email the extras link" (owner, Nov 28): emails the family their extras page; the email counts as an
 * offer, so the page is open again for the days set in Pricing from now.
 */
export async function sendExtrasLinkEmail(row: Booking): Promise<void> {
  if (row.status !== "confirmed" && row.status !== "rescheduled") throw new BookingError("invalid_request", "Only booked sessions have an extras page.");
  const settings = await getExtrasSettings();
  if (!settings?.enabled) throw new BookingError("invalid_request", "Photo extras are turned off in Pricing.");
  const url = extrasUrl(row.bookingReference, row.locale === "es" ? "es" : "en");
  if (!url) throw new BookingError("server_error", "Extras links need ADMIN_SESSION_SECRET.");
  const db = getDb();
  const now = new Date();
  const [claimed] = await db
    .insert(bookingEmails)
    .values({ bookingId: row.id, kind: "extras_link", sessionStart: row.sessionStart })
    .onConflictDoUpdate({ target: [bookingEmails.bookingId, bookingEmails.kind, bookingEmails.sessionStart], set: { status: "sending", attempts: sql`${bookingEmails.attempts} + 1`, error: null, updatedAt: now } })
    .returning({ id: bookingEmails.id, attempts: bookingEmails.attempts });
  try {
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const openUntil = new Date(now.getTime() + settings.openDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const mail = await extrasLinkEmail(row.parentName, { themeId, url, openUntil, locale: row.locale === "es" ? "es" : "en" });
    const { id: resendId } = await sendEmail({
      scope: "resend.extras_link",
      to: row.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.attachments,
      replyTo: emailConfig().notify,
      idempotencyKey: `extras_link/${row.bookingReference}/${claimed.attempts}`,
      reference: row.bookingReference,
    });
    await db.update(bookingEmails).set({ status: "sent", resendId, sentAt: new Date(), updatedAt: new Date() }).where(eq(bookingEmails.id, claimed.id));
  } catch (err) {
    await db.update(bookingEmails).set({ status: "failed", error: err instanceof Error ? err.message.slice(0, 500) : "send failed", updatedAt: new Date() }).where(eq(bookingEmails.id, claimed.id));
    throw err;
  }
}
