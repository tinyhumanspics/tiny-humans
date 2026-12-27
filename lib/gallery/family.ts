import "server-only";
import { after } from "next/server";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { isLifestyle } from "@/config/backdrops";
import { site } from "@/config/site";
import type { AppLocale } from "@/i18n/config";
import { localePath } from "@/i18n/path";
import { addonsFor, setAddonLine } from "@/lib/booking/addons";
import { balanceDueCents, isPaid } from "@/lib/booking/after-session";
import { extrasOwedAfterPaid } from "@/lib/booking/extras";
import { BW_PHOTO_KIND } from "@/lib/booking/extra-babies";
import { bwPhotoLine } from "@/lib/booking/extras-lines";
import { photosLabelOf, termsFor } from "@/lib/booking/terms";
import { getDb } from "@/lib/db/client";
import { bookings, galleries, galleryFavorites, galleryPicks, photoExtraOrders, reviews, type Booking, type GalleryRow } from "@/lib/db/schema";
import { galleryCodeEmail, internalPicksInEmail } from "@/lib/email";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { log } from "@/lib/log";
import { reportFailure } from "@/lib/monitoring/report";
import { bookingPayUrl, reviewLinkPath, waiverResignUrl } from "@/lib/payments/link";
import { boughtFrom } from "@/lib/photo-extras/math";
import { galleryExtrasUrl, getExtrasSettings } from "@/lib/photo-extras/server";
import type { ExtraLine, ExtrasBought } from "@/lib/photo-extras/types";
import { getSiteSettings } from "@/lib/settings/server";
import { secondAskFor } from "@/lib/waiver/server";
import { emailHashOf, newCode } from "./auth";
import { copyInto, copyName, downloadUrl, driveProblem, listPhotos, listVideos, newPicksFolderFor, picksFolderFor, type DrivePhoto, type DriveVideo } from "./drive";
import { closesAtFor, isClosed } from "./closing";
import { inOrder } from "./order";
import { looksLikeToken, linkToken, tokenHash } from "./link";
import { bwCharge, canChoose, choseAgain, extraPicks, pendingExtras, pickLimit, type BwTerms, type PickLimit } from "./limit";
import { roundForSend } from "./rounds";
import { bwName, isRaw, photoRef, welcomeName } from "./names";
import type { FamilyFinal, FamilyGallery, FamilyGalleryItem, FamilyLinkView } from "./types";

/**
 * The family's gallery (brief 09), server side: which galleries an email can open, the sneak peek photos (from the
 * family's OneDrive "Sneak peek" folder and its subfolders), choosing and sending picks. Every call checks that the
 * gallery belongs to the signed-in email. Photos never leave OneDrive: the browser gets our own photo URLs only.
 */
/** A closed gallery can still sign in: the family sees "This gallery is closed" (and how to reach us). */
const SIGN_IN_STAGES = ["peek", "editing", "final", "closed"] as const;
/** The same hash as emailHashOf(), computed by the database from bookings.email. */
const emailHashSql = sql`encode(sha256(convert_to(lower(trim(${bookings.email})), 'UTF8')), 'hex')`;

export class GalleryError extends Error {
  /** `limit` with "full": the number they can choose now (the owner may have changed it while their page was open). */
  constructor(readonly code: "not_found" | "closed" | "full" | "sent" | "none" | "photo" | "unpaid", readonly limit?: number) {
    super(code);
  }
}

/** Galleries this email can open, newest session first. */
async function rowsFor(emailHash: string): Promise<{ g: GalleryRow; b: Booking }[]> {
  return getDb()
    .select({ g: galleries, b: bookings })
    .from(galleries)
    .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
    .where(and(sql`${emailHashSql} = ${emailHash}`, inArray(galleries.stage, [...SIGN_IN_STAGES])))
    .orderBy(sql`${bookings.sessionDate} desc`);
}

/** The gallery as the family sees it now: "closed" once its 30 days are over, even before the daily check ran. */
const asNow = (g: GalleryRow): GalleryRow => (isClosed(g) ? { ...g, stage: "closed" } : g);

async function owned(emailHash: string, galleryId: string): Promise<{ g: GalleryRow; b: Booking }> {
  if (!/^[0-9a-f-]{36}$/.test(galleryId)) throw new GalleryError("not_found");
  const hit = (await rowsFor(emailHash)).find((r) => r.g.id === galleryId);
  if (!hit) throw new GalleryError("not_found");
  return { g: asNow(hit.g), b: hit.b };
}

export async function galleriesFor(emailHash: string): Promise<FamilyGalleryItem[]> {
  return (await rowsFor(emailHash)).map(({ g, b }) => ({ id: g.id, babyName: b.babyName?.trim() || null, sessionDate: b.sessionDate, stage: asNow(g).stage as FamilyGalleryItem["stage"] }));
}

/** "Send my code": emails a code when this email has an open gallery. Says nothing either way (no one can test emails). */
export async function sendLoginCode(email: string, locale: AppLocale): Promise<void> {
  const emailHash = emailHashOf(email);
  const [first] = await rowsFor(emailHash);
  if (!first) return;
  const code = await newCode(emailHash);
  if (!code) return;
  const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
  const mail = await galleryCodeEmail({ code, parentName: first.b.parentName, babyName: first.b.babyName, themeId, locale });
  await sendEmail({ scope: "resend.gallery_code", to: first.b.email, subject: mail.subject, html: mail.html, text: mail.text, attachments: mail.attachments, replyTo: emailConfig().notify, reference: first.b.bookingReference });
}

/** What their paid photo extras orders bought (extra photos, the full gallery, the RAW files). */
export async function boughtFor(bookingId: string): Promise<ExtrasBought> {
  const orders = await getDb().select({ lines: photoExtraOrders.lines }).from(photoExtraOrders).where(and(eq(photoExtraOrders.bookingId, bookingId), eq(photoExtraOrders.status, "paid")));
  return boughtFrom(orders.map((o) => ({ lines: o.lines as ExtraLine[] })));
}

/**
 * The limit for this family now: the owner's number (or the bundle's) + extra photos bought; the full gallery, bought
 * on /extras or given by the owner's "Full edited gallery" switch (owner, Dec 15).
 */
export async function limitFor(b: Booking, g: GalleryRow): Promise<PickLimit> {
  const [terms, bought] = await Promise.all([termsFor([b.id]), boughtFor(b.id)]);
  return pickLimit({ ownerNumber: g.pickLimit, bundleLabel: photosLabelOf(b, terms[0]), extrasBought: bought.extras, fullBought: bought.full || g.fullGallery });
}

/** A folder's files, read from OneDrive at most once a minute per gallery (each photo request checks this list). */
function folderCache<T>(read: (folderId: string) => Promise<T[]>) {
  const seen = new Map<string, { at: number; files: T[] }>();
  return {
    forget: (key: string) => seen.delete(key),
    async get(key: string, folderId: string | null): Promise<T[]> {
      if (!folderId) return [];
      const hit = seen.get(key);
      if (hit && Date.now() - hit.at < 60_000) return hit.files;
      const files = await read(folderId);
      seen.set(key, { at: Date.now(), files });
      return files;
    },
  };
}
const peekCache = folderCache((folderId) => listPhotos(folderId, true));
const finalCache = folderCache((folderId) => listPhotos(folderId));
const videoCache = folderCache(listVideos);
/** The sneak peek photos, straight from the camera: RAW files too (owner, Dec 13). */
export const peekPhotos = (g: GalleryRow) => peekCache.get(g.id, g.peekFolderId);
/** The owner just changed something (delivered, saved): read the folders again on the next request. */
export function forgetPhotos(galleryId: string): void {
  peekCache.forget(galleryId);
  finalCache.forget(galleryId);
  videoCache.forget(galleryId);
}
/** The edited photos: the family's OneDrive "Finished pictures" folder (and its subfolders), in the owner's order. */
export const finalPhotos = async (g: GalleryRow) => inOrder(await finalCache.get(g.id, g.finalFolderId), g.finalOrder);
/** The edited video: "Finalized video" (owner, Dec 12). A problem with it never keeps the family from their photos. */
async function finalVideos(g: GalleryRow): Promise<DriveVideo[]> {
  try {
    return await videoCache.get(g.id, g.videoFolderId);
  } catch (err) {
    log.error("gallery", "Couldn't read the video folder", { error: err as Error });
    await reportFailure("onedrive", `A family's video didn't load in their gallery: ${driveProblem(err)}`, { severity: "error" });
    return [];
  }
}

const delivered = (g: GalleryRow) => g.stage === "final" || g.stage === "closed";

/** Paid in full: nothing left to pay, or the session payment went through. Downloads unlock then. */
export async function paidUp(b: Booking): Promise<boolean> {
  return (await balanceDueCents(b)) <= 0 || (await isPaid(b.id));
}

/** "Ask them to pay first" (owner, Dec 26): their balance isn't paid, so the sneak peek waits (see galleries.pay_first). */
const mustPay = async (g: GalleryRow, b: Booking) => g.payFirst && !(await paidUp(b));

/**
 * Finished photos get the logo in the middle while the balance isn't paid (owner, Dec 4), unless the owner switched
 * it off in "3 · Deliver". `asked`: the page asked for the marked copy (its photo URLs carry w=1 while unpaid, so the
 * browser never shows a cached marked copy after they pay); more marking is always safe, so then nothing is checked.
 */
async function markFinal(g: GalleryRow, b: Booking, asked: boolean): Promise<boolean> {
  if (!g.finalWatermark) return false;
  return asked || !(await paidUp(b));
}

/** The family link: its secret comes from the gallery and the link's number (only its hash is saved). */
const linkSecret = () => process.env.GALLERY_SESSION_SECRET ?? "";
const linkUrlOf = (g: GalleryRow, locale: AppLocale) => (g.familyTokenHash && g.familyLinkVersion ? `${site.url.replace(/\/$/, "")}${localePath(`/g/${linkToken(linkSecret(), g.id, g.familyLinkVersion)}`, locale)}` : null);

async function picksOf(galleryId: string) {
  return getDb().select().from(galleryPicks).where(eq(galleryPicks.galleryId, galleryId)).orderBy(asc(galleryPicks.createdAt));
}

/**
 * Black and white picks (owner, Dec 20): Pricing → Photo extras says how many are free and the price after (null = no
 * settings yet). Once they sent their picks, the free number they had then stays theirs (owner, Dec 26: 3 → 1).
 */
async function bwTerms(g: Pick<GalleryRow, "bwFree"> | null): Promise<BwTerms | null> {
  const s = await getExtrasSettings();
  return s ? { free: g?.bwFree ?? s.bwFree, priceCents: s.bwPhotoCents } : null;
}

const bwIds = (picks: { itemId: string; bw: boolean }[]) => picks.filter((p) => p.bw).map((p) => p.itemId);

/**
 * After they send their picks: the black and white ones past the free ones go on their balance (a booking add-on line,
 * so the pay link charges it). A line already there keeps its price; fewer of them (after "Reopen sneak peek") lowers it.
 */
async function chargeBw(b: Booking, g: GalleryRow): Promise<void> {
  try {
    const [terms, picks, lines] = await Promise.all([bwTerms(g), picksOf(g.id), addonsFor([b.id])]);
    if (terms && g.bwFree === null) await getDb().update(galleries).set({ bwFree: terms.free }).where(eq(galleries.id, g.id));
    const now = (lines.get(b.id) ?? []).find((l) => l.kind === BW_PHOTO_KIND);
    if (!terms && !now) return;
    const { extra } = bwCharge(picks.filter((p) => p.bw).length, terms ?? { free: 0, priceCents: now!.unitPriceCents });
    if (extra === (now?.quantity ?? 0)) return;
    await setAddonLine(b.id, BW_PHOTO_KIND, bwPhotoLine(extra, now?.unitPriceCents ?? terms!.priceCents));
  } catch (err) {
    log.error("gallery", "Black and white charge not added", { error: err as Error, reference: b.bookingReference });
    await reportFailure("booking", "Their black and white photos past the free ones weren't added to their balance. Check their card in Leads.", { severity: "error", ref: b.bookingReference });
  }
}

/**
 * Paid in full (owner, Dec 20: families pay right after the session): their pay link, which opens right after they send
 * black and white photos past the free ones and charges just those. Null = not paid in full (they go on the balance).
 */
async function payNowUrl(b: Booking, locale: AppLocale): Promise<string | null> {
  return (await extrasOwedAfterPaid(b, await balanceDueCents(b))) === null ? null : bookingPayUrl(b.bookingReference, locale);
}

/** The second ask (owner, Dec 13), right after they send their picks: the release to sign, until they answer. Best effort. */
async function portfolioLinkFor(b: Booking, g: GalleryRow, locale: AppLocale): Promise<string | null> {
  if (g.stage !== "editing") return null;
  try {
    return (await secondAskFor(b.id, g))?.answer === "waiting" ? waiverResignUrl(b.bookingReference, locale) : null;
  } catch (err) {
    log.error("gallery", "Couldn't check the portfolio question", { error: err as Error, reference: b.bookingReference });
    return null;
  }
}

/** "No, thanks" to the second ask: their photos stay private and the gallery doesn't ask again. */
export async function declinePortfolio(emailHash: string, galleryId: string): Promise<void> {
  const { g } = await owned(emailHash, galleryId);
  await getDb().update(galleries).set({ portfolioDeclinedAt: new Date(), updatedAt: new Date() }).where(and(eq(galleries.id, g.id), isNull(galleries.portfolioDeclinedAt)));
}

/** The delivered gallery: finished photos, the cover and note, open until, paid or not, favorites, the family link. */
async function finalOf(g: GalleryRow, b: Booking, picks: { sentAt: Date | null }[], locale: AppLocale, now?: Date): Promise<FamilyFinal> {
  const [photos, videos, paid, favs, extras] = await Promise.all([
    finalPhotos(g),
    finalVideos(g),
    paidUp(b),
    getDb().select({ itemId: galleryFavorites.itemId }).from(galleryFavorites).where(eq(galleryFavorites.galleryId, g.id)),
    getExtrasSettings(),
  ]);
  return {
    photos: photos.map((p) => ({ id: p.id, section: p.section, name: photoRef(p.name) })),
    sections: [...new Set(photos.map((p) => p.section).filter((s): s is string => Boolean(s)))],
    videos: videos.map((v) => ({ id: v.id, size: v.size })),
    coverId: photos.some((p) => p.id === g.coverItemId) ? g.coverItemId : (photos[0]?.id ?? null),
    note: g.note,
    // the owner's preview before delivery (`now`): the day it would close if delivered now
    closesAt: (g.closesAt ?? (now ? closesAtFor(now) : null))?.toISOString() ?? null,
    paid,
    downloads: g.finalDownloads,
    marked: g.finalWatermark && !paid,
    payUrl: paid ? null : bookingPayUrl(b.bookingReference, locale),
    favorites: favs.map((f) => f.itemId).filter((id) => photos.some((p) => p.id === id)),
    pending: pendingExtras(picks, [g.deliveredAt, g.extrasReadyAt]),
    pendingHours: extras?.extrasDeliveryHours ?? null,
    link: linkUrlOf(g, locale),
  };
}

/** The review asks' form (signed link) and whether they already left a review (owner, Dec 17). */
async function reviewOf(b: Booking, locale: AppLocale): Promise<FamilyGallery["review"]> {
  const url = reviewLinkPath(b.bookingReference, locale);
  if (!url) return null;
  const [done] = await getDb().select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, b.id)).limit(1);
  return { url, done: Boolean(done) };
}

export async function familyGallery(emailHash: string, galleryId: string, locale: AppLocale): Promise<FamilyGallery> {
  const { g, b } = await owned(emailHash, galleryId);
  return viewOf(g, b, locale);
}

/**
 * "See what they see" (owner, Dec 17): the family's own gallery page for the owner, from their card. Before delivery it
 * shows the finished photos as they will look once delivered. Nothing here is saved or sent.
 */
export async function ownerPreview(b: Booking): Promise<{ gallery: FamilyGallery; delivered: boolean } | null> {
  const [g] = await getDb().select().from(galleries).where(eq(galleries.bookingId, b.id)).limit(1);
  if (!g?.finalFolderId) return null;
  return { gallery: await viewOf(asNow(g), b, b.locale, new Date()), delivered: delivered(g) };
}

async function viewOf(g: GalleryRow, b: Booking, locale: AppLocale, preview?: Date): Promise<FamilyGallery> {
  const welcome = welcomeName({ ...b, familyVideo: isLifestyle(b.packageInclusions ?? []) });
  const who = { id: g.id, babyName: b.babyName?.trim() || null, welcome, parentName: b.parentName.split(" ")[0], sessionDate: b.sessionDate, bundleName: b.packageName };
  if (g.stage === "closed") {
    return { ...who, stage: "closed", closedOn: g.closesAt?.toISOString() ?? null, limit: 0, full: false, choosing: false, photos: [], sections: [], picks: [], sent: [], extrasUrl: null, portfolioUrl: null, final: null, originals: null, review: null };
  }
  const [limit, photos, picks, extrasUrl, portfolioUrl, review, terms, payUrl, waits, owed] = await Promise.all([
    limitFor(b, g),
    peekPhotos(g),
    picksOf(g.id),
    galleryExtrasUrl(b, locale),
    portfolioLinkFor(b, g, locale),
    reviewOf(b, locale),
    bwTerms(g),
    payNowUrl(b, locale),
    mustPay(g, b),
    balanceDueCents(b),
  ]);
  const payFirst = waits ? { cents: owed, url: bookingPayUrl(b.bookingReference, locale) } : null;
  const sections = [...new Set(photos.map((p) => p.section).filter((s): s is string => Boolean(s)))];
  return {
    ...who,
    stage: (preview ? "final" : g.stage) as FamilyGallery["stage"],
    closedOn: null,
    limit: limit.total,
    full: limit.full,
    choosing: canChoose(g, limit, picks),
    photos: photos.map((p) => ({ id: p.id, section: p.section, name: photoRef(p.name) })),
    sections,
    picks: picks.map((p) => p.itemId),
    sent: picks.filter((p) => p.sentAt).map((p) => p.itemId),
    payFirst,
    // they pay before they send, so black and white past the free ones is paid right after
    bw: terms && !limit.full && !g.finalOnly ? { ids: bwIds(picks), ...terms, payUrl: payFirst?.url ?? payUrl } : null,
    extrasUrl,
    portfolioUrl,
    final: delivered(g) || preview ? await finalOf(g, b, picks, locale, preview) : null,
    originals: g.peekDownloads && photos.length ? { count: photos.length, raw: photos.some((p) => isRaw(p.name)) } : null,
    review,
  };
}

/** A heart on a finished photo (their favorites). */
export async function setFavorite(emailHash: string, galleryId: string, itemId: string, on: boolean): Promise<string[]> {
  const { g } = await owned(emailHash, galleryId);
  if (g.stage !== "final") throw new GalleryError("closed");
  const db = getDb();
  if (on) {
    const photo = (await finalPhotos(g)).find((p) => p.id === itemId);
    if (!photo) throw new GalleryError("photo");
    await db.insert(galleryFavorites).values({ galleryId: g.id, itemId, fileName: photo.name }).onConflictDoNothing();
  } else {
    await db.delete(galleryFavorites).where(and(eq(galleryFavorites.galleryId, g.id), eq(galleryFavorites.itemId, itemId)));
  }
  return (await db.select({ itemId: galleryFavorites.itemId }).from(galleryFavorites).where(eq(galleryFavorites.galleryId, g.id))).map((f) => f.itemId);
}

/** "Make a new link" (the old one stops working) or "Turn the link off". Returns the link while it's on. */
export async function setFamilyLink(emailHash: string, galleryId: string, on: boolean, locale: AppLocale): Promise<string | null> {
  const { g } = await owned(emailHash, galleryId);
  if (g.stage !== "final") throw new GalleryError("closed");
  const db = getDb();
  if (!on) {
    await db.update(galleries).set({ familyTokenHash: null, updatedAt: new Date() }).where(eq(galleries.id, g.id));
    return null;
  }
  const version = (g.familyLinkVersion ?? 0) + 1;
  const [row] = await db.update(galleries).set({ familyLinkVersion: version, familyTokenHash: tokenHash(linkToken(linkSecret(), g.id, version)), updatedAt: new Date() }).where(eq(galleries.id, g.id)).returning();
  return linkUrlOf(row, locale);
}

/** The gallery behind a family link, or why it doesn't open (off, closed, not delivered yet). */
async function linkHit(token: string, now: Date): Promise<{ g: GalleryRow; b: Booking } | { state: "off" | "closed" | "wait" }> {
  if (!looksLikeToken(token)) return { state: "off" };
  const [hit] = await getDb().select({ g: galleries, b: bookings }).from(galleries).innerJoin(bookings, eq(bookings.id, galleries.bookingId)).where(eq(galleries.familyTokenHash, tokenHash(token))).limit(1);
  if (!hit) return { state: "off" };
  if (isClosed(hit.g, now)) return { state: "closed" };
  if (hit.g.stage !== "final") return { state: "wait" };
  return hit;
}

/** /g/<token>: what grandparents see. View only: the finished photos while the gallery is open. */
export async function familyLinkView(token: string, now = new Date()): Promise<FamilyLinkView> {
  const hit = await linkHit(token, now);
  if ("state" in hit) return hit;
  const { g, b } = hit;
  const [photos, videos, marked] = await Promise.all([finalPhotos(g), finalVideos(g), markFinal(g, b, false)]);
  const last = b.parentName.trim().split(/\s+/);
  return {
    state: "ok",
    babyName: b.babyName?.trim() || null,
    familyName: last.length > 1 ? last[last.length - 1] : null,
    note: g.note,
    coverId: photos.some((p) => p.id === g.coverItemId) ? g.coverItemId : (photos[0]?.id ?? null),
    closesAt: g.closesAt?.toISOString() ?? null,
    marked,
    photos: photos.map((p) => ({ id: p.id, section: p.section })),
    sections: [...new Set(photos.map((p) => p.section).filter((s): s is string => Boolean(s)))],
    videos: marked ? [] : videos.map((v) => v.id),
  };
}

/** Is this one of their finished files (an edited photo, or the video: its still picture)? */
const isFinal = async (g: GalleryRow, itemId: string) => (await finalPhotos(g)).some((p) => p.id === itemId) || (await finalVideos(g)).some((v) => v.id === itemId);

/** A photo on the family link: only that gallery's finished photos, while the link works. Marked while unpaid. */
export async function linkPhoto(token: string, itemId: string, asked: boolean): Promise<{ watermark: boolean }> {
  const hit = await linkHit(token, new Date());
  if ("state" in hit || !(await isFinal(hit.g, itemId))) throw new GalleryError("photo");
  return { watermark: await markFinal(hit.g, hit.b, asked) };
}

/** A player asks for its video piece by piece: OneDrive's address (good for about an hour) is kept for 10 minutes. */
const playCache = new Map<string, { at: number; url: string }>();

/**
 * Where their finished video plays from. A video can't carry the logo like the photos do, so while the photos are marked
 * (not paid yet, and the owner's "Watermark until they pay" is on) it doesn't open.
 */
async function playFrom(g: GalleryRow, b: Booking, itemId: string): Promise<string> {
  if (!(await finalVideos(g)).some((v) => v.id === itemId)) throw new GalleryError("photo");
  if (await markFinal(g, b, false)) throw new GalleryError("unpaid");
  const hit = playCache.get(itemId);
  if (hit && Date.now() - hit.at < 600_000) return hit.url;
  const { url } = await downloadUrl(itemId);
  playCache.set(itemId, { at: Date.now(), url });
  return url;
}

/** The signed-in family's video. */
export async function familyVideo(emailHash: string, galleryId: string, itemId: string): Promise<string> {
  const { g, b } = await owned(emailHash, galleryId);
  if (g.stage !== "final") throw new GalleryError("closed");
  return playFrom(g, b, itemId);
}

/** The video on the family link, while the link works. */
export async function linkVideo(token: string, itemId: string): Promise<string> {
  const hit = await linkHit(token, new Date());
  if ("state" in hit) throw new GalleryError("photo");
  return playFrom(hit.g, hit.b, itemId);
}

/**
 * Full-size files to save, only their own: finished photos and the video once delivered and paid, while the owner's
 * "Let them download the finished photos" is on; the sneak peek's original (RAW) files while the owner's "Let them
 * download the sneak peek" is on (owner, Dec 15), once their balance is paid when they're asked to pay first (Dec 26).
 */
export async function downloadsFor(emailHash: string, galleryId: string, itemIds: string[]): Promise<{ id: string; name: string; url: string }[]> {
  const { g, b } = await owned(emailHash, galleryId);
  if (g.stage === "closed") throw new GalleryError("closed");
  const asked = (files: { id: string }[]) => files.filter((p) => itemIds.includes(p.id));
  const originals = g.peekDownloads ? asked(await peekPhotos(g)) : [];
  const finished = g.stage === "final" ? asked([...(await finalPhotos(g)), ...(await finalVideos(g))]).filter((p) => !originals.some((o) => o.id === p.id)) : [];
  if (originals.length && (await mustPay(g, b))) throw new GalleryError("unpaid");
  if (finished.length && !g.finalDownloads) throw new GalleryError("closed");
  if (finished.length && !(await paidUp(b))) throw new GalleryError("unpaid");
  const wanted = [...originals, ...finished].slice(0, 200);
  if (!wanted.length) throw new GalleryError(g.stage === "final" || g.peekDownloads ? "photo" : "closed");
  return Promise.all(wanted.map(async (p) => ({ id: p.id, ...(await downloadUrl(p.id)) })));
}

/** Choose or unchoose one photo (a sent pick stays). Returns their picks and how many they can choose now. */
export async function setPick(emailHash: string, galleryId: string, itemId: string, chosen: boolean): Promise<{ picks: string[]; limit: number; bw: string[] }> {
  const { g, b } = await owned(emailHash, galleryId);
  if (g.stage === "closed") throw new GalleryError("closed");
  const db = getDb();
  const [limit, picks] = await Promise.all([limitFor(b, g), picksOf(g.id)]);
  const mine = picks.find((p) => p.itemId === itemId);
  if (!chosen) {
    if (mine?.sentAt) throw new GalleryError("sent");
    await db.delete(galleryPicks).where(and(eq(galleryPicks.galleryId, g.id), eq(galleryPicks.itemId, itemId), isNull(galleryPicks.sentAt)));
    const left = picks.filter((p) => p.itemId !== itemId);
    return { picks: left.map((p) => p.itemId), limit: limit.total, bw: bwIds(left) };
  }
  if (mine) return { picks: picks.map((p) => p.itemId), limit: limit.total, bw: bwIds(picks) };
  if (!canChoose(g, limit, picks)) throw new GalleryError("closed");
  if (picks.length >= limit.total) throw new GalleryError("full", limit.total);
  const photo = (await peekPhotos(g)).find((p) => p.id === itemId);
  if (!photo) throw new GalleryError("photo");
  await db.insert(galleryPicks).values({ galleryId: g.id, itemId, fileName: photo.name }).onConflictDoNothing();
  // two taps at once from two phones: never more than the limit
  const now = await picksOf(g.id);
  if (now.length > limit.total) {
    await db.delete(galleryPicks).where(and(eq(galleryPicks.galleryId, g.id), eq(galleryPicks.itemId, itemId), isNull(galleryPicks.sentAt)));
    throw new GalleryError("full", limit.total);
  }
  return { picks: now.map((p) => p.itemId), limit: limit.total, bw: bwIds(now) };
}

/** Black and white on one of their picks, or back to color (owner, Dec 20). A sent pick stays as it was sent. */
export async function setBw(emailHash: string, galleryId: string, itemId: string, on: boolean): Promise<{ picks: string[]; limit: number; bw: string[] }> {
  const { g, b } = await owned(emailHash, galleryId);
  if (g.stage === "closed" || g.finalOnly) throw new GalleryError("closed");
  const [limit, picks] = await Promise.all([limitFor(b, g), picksOf(g.id)]);
  const mine = picks.find((p) => p.itemId === itemId);
  if (!mine) throw new GalleryError("photo");
  if (mine.sentAt) throw new GalleryError("sent");
  if (mine.bw !== on) await getDb().update(galleryPicks).set({ bw: on }).where(and(eq(galleryPicks.galleryId, g.id), eq(galleryPicks.itemId, itemId), isNull(galleryPicks.sentAt)));
  const now = picks.map((p) => (p.itemId === itemId ? { ...p, bw: on } : p));
  return { picks: now.map((p) => p.itemId), limit: limit.total, bw: bwIds(now) };
}

/**
 * "Send my picks" (and later "Send my N extra picks"): they can't change them after this. The first time, the gallery
 * moves to Editing. After the answer goes out: the new picks are copied into OneDrive → Their picks, and the owner
 * gets "Picks in". After "Reopen sneak peek" it's the Sneak peek step again, so these go into a new folder (picksFolderFor).
 * After delivery they go into New picks (newPicksFolderFor).
 */
export async function sendPicks(emailHash: string, galleryId: string, locale: AppLocale): Promise<FamilyGallery> {
  const { g, b } = await owned(emailHash, galleryId);
  const db = getDb();
  const [limit, picks] = await Promise.all([limitFor(b, g), picksOf(g.id)]);
  const fresh = picks.filter((p) => !p.sentAt);
  if (g.stage === "closed") throw new GalleryError("closed");
  if (!fresh.length) throw new GalleryError("none");
  if (limit.full) throw new GalleryError("closed");
  if (picks.length > limit.total) throw new GalleryError("full", limit.total);
  if (await mustPay(g, b)) throw new GalleryError("unpaid");
  const now = new Date();
  // the round these go into (owner, Dec 19): 1 until delivery, then each new batch of photos to edit is the next one
  const round = roundForSend(picks, g);
  const marked = await db.update(galleryPicks).set({ sentAt: now, roundNo: round.round }).where(and(eq(galleryPicks.galleryId, g.id), isNull(galleryPicks.sentAt))).returning({ itemId: galleryPicks.itemId });
  // sent from two phones at once: the other one already copies them and emails the owner
  if (!marked.length) return familyGallery(emailHash, galleryId, locale);
  if (g.stage === "peek") await db.update(galleries).set({ stage: "editing", picksSentAt: g.picksSentAt ?? now, picksFolderId: null, updatedAt: now }).where(eq(galleries.id, g.id));
  await chargeBw(b, g);
  const run = () => afterPicks(g.id, b, picks, limit, now, round);
  try {
    after(run);
  } catch {
    void run();
  }
  return familyGallery(emailHash, galleryId, locale);
}

/** Copies the new picks (not sent before) into their picks folder and emails the owner. Never throws. */
async function afterPicks(galleryId: string, b: Booking, picks: (typeof galleryPicks.$inferSelect)[], limit: PickLimit, at: Date, round: { round: number; fresh: boolean }): Promise<void> {
  const db = getDb();
  const fresh = picks.filter((p) => !p.sentAt);
  let folder = "not copied (see their card)";
  let again = false;
  let g: GalleryRow | undefined;
  try {
    [g] = await db.select().from(galleries).where(eq(galleries.id, galleryId)).limit(1);
    if (g?.clientFolderId) {
      // after delivery (owner, Dec 18): the round's own folder (Round 2, 3…; New picks before Dec 19), so the owner sees which ones to edit
      const late = Boolean(g.deliveredAt);
      again = !late && fresh.length === picks.length && choseAgain(g.picksSentAt, [at]);
      const place = { clientFolderId: g.clientFolderId, numberedFolders: g.numberedFolders };
      const target = late
        ? await newPicksFolderFor({ ...place, newPicksFolderId: g.newPicksFolderId }, round.fresh, round.round)
        : await picksFolderFor({ ...place, picksFolderId: g.picksFolderId }, choseAgain(g.picksSentAt, picks.map((p) => p.sentAt ?? at)));
      if (target.id !== (late ? g.newPicksFolderId : g.picksFolderId)) await db.update(galleries).set({ ...(late ? { newPicksFolderId: target.id } : { picksFolderId: target.id }), updatedAt: new Date() }).where(eq(galleries.id, g.id));
      const photos = await peekPhotos(g);
      // a black and white one says so in its name (owner, Dec 20): "DSC01234 B&W.ARW"
      const bw = new Set(bwIds(fresh));
      await copyInto(target.id, fresh.map(({ itemId }) => photos.find((p) => p.id === itemId)).filter((p): p is DrivePhoto => Boolean(p)).map((p) => ({ id: p.id, name: bw.has(p.id) ? bwName(copyName(p)) : copyName(p) })));
      folder = `OneDrive › Tiny Humans/Clients/${g.folderName ?? "…"}/${target.name}`;
    }
  } catch (err) {
    log.error("gallery", "Picks not copied", { error: err as Error, reference: b.bookingReference });
    await reportFailure("onedrive", `Picks not copied into their picks folder: ${driveProblem(err)}`, { severity: "error", ref: b.bookingReference });
  }
  try {
    const mail = await internalPicksInEmail({
      reference: b.bookingReference,
      parentName: b.parentName,
      babyName: b.babyName,
      bundleName: b.packageName,
      again,
      sentNow: fresh.length,
      sentTotal: picks.length,
      limit: limit.total,
      bought: extraPicks(limit, picks).filter((p) => fresh.includes(p)).map((p) => p.fileName),
      bw: await bwSummary(fresh, picks, g ?? null),
      folder,
      leadUrl: `${site.url.replace(/\/$/, "")}/admin/leads?lead=${encodeURIComponent(b.bookingReference)}`,
      at,
    });
    const cfg = emailConfig();
    await sendEmail({ scope: "resend.internal", from: cfg.internalFrom, to: cfg.notify, subject: mail.subject, html: mail.html, text: mail.text, replyTo: b.email, idempotencyKey: `gallery-picks/${galleryId}/${at.getTime()}`, reference: b.bookingReference });
  } catch (err) {
    log.error("gallery", "Picks email not sent", { error: err as Error, reference: b.bookingReference });
  }
}

/** "Picks in": the new picks they want in black and white, and what the ones past the free ones added (null = none). */
async function bwSummary(fresh: { fileName: string; bw: boolean }[], picks: { bw: boolean }[], g: GalleryRow | null): Promise<{ names: string[]; total: number; extra: number; free: number; cents: number } | null> {
  const names = fresh.filter((p) => p.bw).map((p) => p.fileName);
  if (!names.length) return null;
  const total = picks.filter((p) => p.bw).length;
  const terms = (await bwTerms(g).catch(() => null)) ?? { free: total, priceCents: 0 };
  return { names, total, free: terms.free, ...bwCharge(total, terms) };
}

/** A photo for the owner's preview (signed in to /admin): marked as the family would see it. */
export async function ownerPhoto(galleryId: string, itemId: string, asked: boolean): Promise<{ watermark: boolean; final: boolean; raw?: boolean }> {
  const { g, b } = await ownerRows(galleryId);
  if (await isFinal(g, itemId)) return { watermark: await markFinal(g, b, asked), final: true };
  const photo = (await peekPhotos(g)).find((p) => p.id === itemId);
  if (!photo) throw new GalleryError("photo");
  return { watermark: g.watermark, final: false, raw: isRaw(photo.name) };
}

/** The video in the owner's preview. */
export async function ownerVideo(galleryId: string, itemId: string): Promise<string> {
  const { g, b } = await ownerRows(galleryId);
  return playFrom(g, b, itemId);
}

async function ownerRows(galleryId: string): Promise<{ g: GalleryRow; b: Booking }> {
  if (!/^[0-9a-f-]{36}$/.test(galleryId)) throw new GalleryError("not_found");
  const [hit] = await getDb().select({ g: galleries, b: bookings }).from(galleries).innerJoin(bookings, eq(bookings.id, galleries.bookingId)).where(eq(galleries.id, galleryId)).limit(1);
  if (!hit) throw new GalleryError("not_found");
  return hit;
}

/**
 * For a photo request: is this item one of this family's photos, and how is it marked? Sneak peek: the logo +
 * "SNEAK PEEK" (the gallery's switch). Finished (and the video's still picture): the logo alone while unpaid (see
 * markFinal). None once closed. `big`: full screen, which waits for their balance on the sneak peek when they're asked
 * to pay first (owner, Dec 26).
 */
export async function familyPhoto(emailHash: string, galleryId: string, itemId: string, asked: boolean, big = false): Promise<{ watermark: boolean; final: boolean; raw?: boolean }> {
  const { g, b } = await owned(emailHash, galleryId);
  if (g.stage === "closed") throw new GalleryError("closed");
  if (delivered(g) && (await isFinal(g, itemId))) return { watermark: await markFinal(g, b, asked), final: true };
  const photo = (await peekPhotos(g)).find((p) => p.id === itemId);
  if (!photo) throw new GalleryError("photo");
  if (big && (await mustPay(g, b))) throw new GalleryError("unpaid");
  return { watermark: g.watermark, final: false, raw: isRaw(photo.name) };
}
