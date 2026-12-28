import "server-only";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { revalidateTag, unstable_cache } from "next/cache";
import { getDb, isDatabaseConfigured } from "@/lib/db/client";
import { bookings, reviews, type Booking, type Review } from "@/lib/db/schema";
import { reviewLinkPath, verifyReviewLink } from "@/lib/payments/link";
import { AFTER_KINDS, findByEmailLink } from "@/lib/booking/after-session";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { internalNewReviewEmail } from "@/lib/email";
import { log } from "@/lib/log";
import { reviewsForPage, type PickedReview, type PublicReview, type WebsiteReview } from "./public";
import type { AppLocale } from "@/i18n/config";

/** Cache tag of the reviews the website shows (expired whenever a review or the owner's pick changes). */
export const REVIEWS_TAG = "reviews";

/** After a review, its pick or its lead changes: the next page load shows it. */
export function expireReviews(): void {
  try {
    revalidateTag(REVIEWS_TAG, { expire: 0 });
  } catch {
    /* outside a request */
  }
}

/** Every picked review (the family said OK), newest first, with the pages it's the top quote of. */
const readPickedReviews = unstable_cache(
  async (): Promise<PickedReview[]> => {
    const rows = await getDb()
      .select({ rating: reviews.rating, body: reviews.body, displayName: reviews.displayName, lang: bookings.locale, topEn: reviews.topEn, topEs: reviews.topEs })
      .from(reviews)
      .innerJoin(bookings, eq(bookings.id, reviews.bookingId))
      .where(and(eq(reviews.approved, true), eq(reviews.consentPublic, true)))
      .orderBy(desc(reviews.createdAt))
      .limit(100);
    return rows.map(({ topEn, topEs, ...r }) => ({ ...r, top: [...(topEn ? (["en"] as const) : []), ...(topEs ? (["es"] as const) : [])] }));
  },
  ["public-reviews-v2"],
  { tags: [REVIEWS_TAG], revalidate: 300 },
);

/**
 * The reviews a page in `locale` shows (home page and ad landing page): the owner's top quote for that language first,
 * then the page's language, then the rest (reviewsForPage). Empty without a database or when the query fails: the
 * section then simply isn't shown.
 */
export async function getPublicReviews(locale: AppLocale): Promise<PublicReview[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    return reviewsForPage(await readPickedReviews(), locale);
  } catch (err) {
    log.error("reviews", "Could not load the website reviews (section hidden)", { error: err as Error });
    return [];
  }
}

/** Reviews families send from the link in the gallery email (or their gallery's review card); kept per booking, picked for the website in /admin. */
export interface ReviewInput {
  rating: number;
  body: string;
  displayName: string;
  consentPublic: boolean;
}

/** "Ana Muñoz" → "Ana M." */
export const suggestedName = (parentName: string) => {
  const [first, ...rest] = parentName.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
};

/** Which link opened the form: the gallery email's one-time token, or the gallery's signed link (booking + signature). */
export type ReviewKey = { token: string } | { reference: string; signature: string };

async function bookingFor(key: ReviewKey): Promise<Booking | null> {
  let row: Booking | null = null;
  if ("token" in key) row = await findByEmailLink(key.token, [AFTER_KINDS.gallery]);
  else if (verifyReviewLink(key.reference, key.signature)) {
    const [hit] = await getDb().select().from(bookings).where(eq(bookings.bookingReference, key.reference)).limit(1);
    row = hit ?? null;
  }
  return row && row.status !== "cancelled" ? row : null;
}

/** The paid page's "One tiny favor?" (owner, Dec 17): their review form, or null (a wrong link, or they already left a review). */
export async function paidPageReview(reference: string | undefined, signature: string | undefined, locale: AppLocale): Promise<string | null> {
  if (!reference || !signature || !isDatabaseConfigured()) return null;
  try {
    const row = await bookingFor({ reference, signature });
    if (!row) return null;
    const [done] = await getDb().select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, row.id)).limit(1);
    return done ? null : reviewLinkPath(reference, locale);
  } catch (err) {
    log.warn("reviews", "Paid page review ask skipped", { error: err as Error });
    return null;
  }
}

export async function getReviewForm(key: ReviewKey) {
  const row = await bookingFor(key);
  if (!row) return null;
  const [existing] = await getDb().select().from(reviews).where(eq(reviews.bookingId, row.id)).limit(1);
  return {
    firstName: row.parentName.split(" ")[0],
    suggestedName: suggestedName(row.parentName),
    review: existing ? { rating: existing.rating, body: existing.body, displayName: existing.displayName, consentPublic: existing.consentPublic } : null,
  };
}

/** Saves (or updates) the family's review, then tells the studio. Returns false for an unknown link. */
export async function saveReview(key: ReviewKey, input: ReviewInput): Promise<boolean> {
  const row = await bookingFor(key);
  if (!row) return false;
  const db = getDb();
  const [before] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, row.id)).limit(1);
  const now = new Date();
  await db
    .insert(reviews)
    .values({ bookingId: row.id, ...input })
    // without the family's OK the owner can't keep it picked for the website; what they send now is their own answer
    .onConflictDoUpdate({ target: reviews.bookingId, set: { ...input, ownerOkAt: null, ...(input.consentPublic ? {} : { approved: false, topEn: false, topEs: false }), updatedAt: now } });
  log.info("reviews", before ? "Review updated" : "Review received", { reference: row.bookingReference });
  expireReviews(); // a picked review's new words (or a withdrawn OK) reach the website at once
  try {
    const mail = await internalNewReviewEmail({ reference: row.bookingReference, parentName: row.parentName, email: row.email, ...input, updated: Boolean(before) });
    const cfg = emailConfig();
    await sendEmail({ scope: "resend.internal-review", from: cfg.internalFrom, to: cfg.notify, subject: mail.subject, html: mail.html, text: mail.text, replyTo: row.email, reference: row.bookingReference });
  } catch (err) {
    log.warn("reviews", "Studio notification not sent (review saved)", { reference: row.bookingReference, error: err as Error });
  }
  return true;
}

export async function reviewsFor(bookingIds: string[]): Promise<Review[]> {
  if (!bookingIds.length) return [];
  return getDb().select().from(reviews).where(inArray(reviews.bookingId, bookingIds));
}

/**
 * Owner's pick for the website; only possible when the family said OK. Taking it off also takes it off the top.
 * `saidOk` (owner, Dec 27): they left the box empty but told the owner it's OK, so that's kept with the day.
 */
export async function setReviewApproved(bookingId: string, approved: boolean, saidOk = false): Promise<boolean> {
  const [r] = await getDb().select().from(reviews).where(eq(reviews.bookingId, bookingId)).limit(1);
  if (!r || (approved && !r.consentPublic && !saidOk)) return false;
  const now = new Date();
  await getDb()
    .update(reviews)
    .set({ approved, ...(approved ? {} : { topEn: false, topEs: false }), ...(approved && !r.consentPublic ? { consentPublic: true, ownerOkAt: now } : {}), updatedAt: now })
    .where(eq(reviews.bookingId, bookingId));
  expireReviews();
  return true;
}

/**
 * /admin → Settings, "Reviews on the website" (owner, Dec 19): every review the family said OK to show, newest first,
 * whether it's picked and which pages it's the top quote of.
 */
export async function listWebsiteReviews(): Promise<WebsiteReview[]> {
  const rows = await getDb()
    .select({ r: reviews, reference: bookings.bookingReference, parentName: bookings.parentName, lang: bookings.locale })
    .from(reviews)
    .innerJoin(bookings, eq(bookings.id, reviews.bookingId))
    .where(eq(reviews.consentPublic, true))
    .orderBy(desc(reviews.createdAt));
  return rows.map(({ r, reference, parentName, lang }) => ({
    reference,
    parentName,
    rating: r.rating,
    body: r.body,
    displayName: r.displayName,
    lang,
    at: r.createdAt.toISOString(),
    approved: r.approved,
    top: [...(r.topEn ? (["en"] as const) : []), ...(r.topEs ? (["es"] as const) : [])],
  }));
}

/**
 * Puts a review at the top of the English or the Spanish pages (owner, Dec 19), or takes it off (then the newest review
 * in that language is on top). It must have the family's OK; it's picked for the website too. One per language.
 */
export async function setReviewTop(reference: string, locale: AppLocale, on: boolean): Promise<boolean> {
  const db = getDb();
  const r = await reviewOf(reference);
  if (!r || (on && !r.consentPublic)) return false;
  const column = locale === "es" ? { topEs: false } : { topEn: false };
  const now = new Date();
  if (on) {
    await db.update(reviews).set({ ...column, updatedAt: now }).where(and(eq(locale === "es" ? reviews.topEs : reviews.topEn, true), ne(reviews.id, r.id)));
    await db.update(reviews).set({ approved: true, ...(locale === "es" ? { topEs: true } : { topEn: true }), updatedAt: now }).where(eq(reviews.id, r.id));
  } else {
    await db.update(reviews).set({ ...column, updatedAt: now }).where(eq(reviews.id, r.id));
  }
  expireReviews();
  return true;
}

/** "On the website" in Settings → Reviews on the website: the same pick as the lead's "Use on the website". */
export async function setReviewShown(reference: string, approved: boolean): Promise<boolean> {
  const r = await reviewOf(reference);
  return Boolean(r) && setReviewApproved(r!.bookingId, approved);
}

async function reviewOf(reference: string): Promise<Review | null> {
  const [hit] = await getDb().select({ r: reviews }).from(reviews).innerJoin(bookings, eq(bookings.id, reviews.bookingId)).where(eq(bookings.bookingReference, reference)).limit(1);
  return hit?.r ?? null;
}
