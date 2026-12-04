import "server-only";
import { after } from "next/server";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { site } from "@/config/site";
import type { AppLocale } from "@/i18n/config";
import { photosLabelOf, termsFor } from "@/lib/booking/terms";
import { getDb } from "@/lib/db/client";
import { bookings, galleries, galleryPicks, photoExtraOrders, type Booking, type GalleryRow } from "@/lib/db/schema";
import { galleryCodeEmail, internalPicksInEmail } from "@/lib/email";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { log } from "@/lib/log";
import { reportFailure } from "@/lib/monitoring/report";
import { extrasUrl } from "@/lib/payments/link";
import { boughtFrom, whatsLeft } from "@/lib/photo-extras/math";
import { getExtrasSettings } from "@/lib/photo-extras/server";
import type { ExtraLine } from "@/lib/photo-extras/types";
import { getSiteSettings } from "@/lib/settings/server";
import { emailHashOf, newCode } from "./auth";
import { copyInto, copyName, driveProblem, ensurePicksFolder, listPhotos, type DrivePhoto } from "./drive";
import { pickLimit, stillToChoose, type PickLimit } from "./limit";
import type { FamilyGallery, FamilyGalleryItem } from "./types";

/**
 * The family's gallery (brief 09), server side: which galleries an email can open, the sneak peek photos (from the
 * family's OneDrive "Sneak peek" folder and its subfolders), choosing and sending picks. Every call checks that the
 * gallery belongs to the signed-in email. Photos never leave OneDrive: the browser gets our own photo URLs only.
 */
const OPEN_STAGES = ["peek", "editing", "final"] as const;
/** The same hash as emailHashOf(), computed by the database from bookings.email. */
const emailHashSql = sql`encode(sha256(convert_to(lower(trim(${bookings.email})), 'UTF8')), 'hex')`;

export class GalleryError extends Error {
  constructor(readonly code: "not_found" | "closed" | "full" | "sent" | "none" | "photo") {
    super(code);
  }
}

/** Galleries this email can open, newest session first. */
async function rowsFor(emailHash: string): Promise<{ g: GalleryRow; b: Booking }[]> {
  return getDb()
    .select({ g: galleries, b: bookings })
    .from(galleries)
    .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
    .where(and(sql`${emailHashSql} = ${emailHash}`, inArray(galleries.stage, [...OPEN_STAGES])))
    .orderBy(sql`${bookings.sessionDate} desc`);
}

async function owned(emailHash: string, galleryId: string): Promise<{ g: GalleryRow; b: Booking }> {
  if (!/^[0-9a-f-]{36}$/.test(galleryId)) throw new GalleryError("not_found");
  const hit = (await rowsFor(emailHash)).find((r) => r.g.id === galleryId);
  if (!hit) throw new GalleryError("not_found");
  return hit;
}

export async function galleriesFor(emailHash: string): Promise<FamilyGalleryItem[]> {
  return (await rowsFor(emailHash)).map(({ g, b }) => ({ id: g.id, babyName: b.babyName?.trim() || null, sessionDate: b.sessionDate, stage: g.stage as FamilyGalleryItem["stage"] }));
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

/** The limit for this family now: the owner's number (or the bundle's) + extra photos bought; the full gallery. */
export async function limitFor(b: Booking, g: GalleryRow): Promise<PickLimit> {
  const [terms, orders] = await Promise.all([
    termsFor([b.id]),
    getDb().select({ lines: photoExtraOrders.lines }).from(photoExtraOrders).where(and(eq(photoExtraOrders.bookingId, b.id), eq(photoExtraOrders.status, "paid"))),
  ]);
  const bought = boughtFrom(orders.map((o) => ({ lines: o.lines as ExtraLine[] })));
  return pickLimit({ ownerNumber: g.pickLimit, bundleLabel: photosLabelOf(b, terms[0]), extrasBought: bought.extras, fullBought: bought.full });
}

/** The sneak peek photos, read from OneDrive at most once a minute per gallery (each photo request checks this list). */
const photoCache = new Map<string, { at: number; photos: DrivePhoto[] }>();
export async function peekPhotos(g: GalleryRow): Promise<DrivePhoto[]> {
  if (!g.peekFolderId) return [];
  const hit = photoCache.get(g.id);
  if (hit && Date.now() - hit.at < 60_000) return hit.photos;
  const photos = await listPhotos(g.peekFolderId);
  photoCache.set(g.id, { at: Date.now(), photos });
  return photos;
}

async function picksOf(galleryId: string) {
  return getDb().select().from(galleryPicks).where(eq(galleryPicks.galleryId, galleryId)).orderBy(asc(galleryPicks.createdAt));
}

/** Can they choose right now? The sneak peek step, or extra photos bought after sending. */
const choosing = (g: GalleryRow, limit: PickLimit, picked: number) => !limit.full && (g.stage === "peek" || ((g.stage === "editing" || g.stage === "final") && stillToChoose(limit, picked) > 0));

/** Photo extras: "Want more than N? Add photos", while the page offers something. */
async function extrasLinkFor(b: Booking, locale: AppLocale): Promise<string | null> {
  const settings = await getExtrasSettings();
  if (!settings?.enabled) return null;
  const orders = await getDb().select({ lines: photoExtraOrders.lines }).from(photoExtraOrders).where(and(eq(photoExtraOrders.bookingId, b.id), eq(photoExtraOrders.status, "paid")));
  const left = whatsLeft(settings, boughtFrom(orders.map((o) => ({ lines: o.lines as ExtraLine[] }))));
  return left.extrasLeft > 0 || left.canFull ? extrasUrl(b.bookingReference, locale) : null;
}

export async function familyGallery(emailHash: string, galleryId: string, locale: AppLocale): Promise<FamilyGallery> {
  const { g, b } = await owned(emailHash, galleryId);
  const [limit, photos, picks, extrasLink] = await Promise.all([limitFor(b, g), peekPhotos(g), picksOf(g.id), extrasLinkFor(b, locale)]);
  const sections = [...new Set(photos.map((p) => p.section).filter((s): s is string => Boolean(s)))];
  return {
    id: g.id,
    stage: g.stage as FamilyGallery["stage"],
    babyName: b.babyName?.trim() || null,
    parentName: b.parentName.split(" ")[0],
    sessionDate: b.sessionDate,
    bundleName: b.packageName,
    limit: limit.total,
    full: limit.full,
    choosing: choosing(g, limit, picks.length),
    photos: photos.map((p) => ({ id: p.id, section: p.section })),
    sections,
    picks: picks.map((p) => p.itemId),
    sent: picks.filter((p) => p.sentAt).map((p) => p.itemId),
    extrasUrl: extrasLink,
  };
}

/** Choose or unchoose one photo (a sent pick stays). Returns their picks. */
export async function setPick(emailHash: string, galleryId: string, itemId: string, chosen: boolean): Promise<string[]> {
  const { g, b } = await owned(emailHash, galleryId);
  const db = getDb();
  const [limit, picks] = await Promise.all([limitFor(b, g), picksOf(g.id)]);
  const mine = picks.find((p) => p.itemId === itemId);
  if (!chosen) {
    if (mine?.sentAt) throw new GalleryError("sent");
    await db.delete(galleryPicks).where(and(eq(galleryPicks.galleryId, g.id), eq(galleryPicks.itemId, itemId), isNull(galleryPicks.sentAt)));
    return picks.filter((p) => p.itemId !== itemId).map((p) => p.itemId);
  }
  if (mine) return picks.map((p) => p.itemId);
  if (!choosing(g, limit, picks.length)) throw new GalleryError("closed");
  if (picks.length >= limit.total) throw new GalleryError("full");
  const photo = (await peekPhotos(g)).find((p) => p.id === itemId);
  if (!photo) throw new GalleryError("photo");
  await db.insert(galleryPicks).values({ galleryId: g.id, itemId, fileName: photo.name }).onConflictDoNothing();
  // two taps at once from two phones: never more than the limit
  const now = await picksOf(g.id);
  if (now.length > limit.total) {
    await db.delete(galleryPicks).where(and(eq(galleryPicks.galleryId, g.id), eq(galleryPicks.itemId, itemId), isNull(galleryPicks.sentAt)));
    throw new GalleryError("full");
  }
  return now.map((p) => p.itemId);
}

/**
 * "Send my picks" (and later "Send my N extra picks"): they can't change them after this. The first time, the gallery
 * moves to Editing. After the answer goes out: the new picks are copied into OneDrive → Their picks, and the owner
 * gets "Picks in".
 */
export async function sendPicks(emailHash: string, galleryId: string, locale: AppLocale): Promise<FamilyGallery> {
  const { g, b } = await owned(emailHash, galleryId);
  const db = getDb();
  const [limit, picks] = await Promise.all([limitFor(b, g), picksOf(g.id)]);
  const fresh = picks.filter((p) => !p.sentAt);
  if (!fresh.length) throw new GalleryError("none");
  if (limit.full) throw new GalleryError("closed");
  if (picks.length > limit.total) throw new GalleryError("full");
  const now = new Date();
  await db.update(galleryPicks).set({ sentAt: now }).where(and(eq(galleryPicks.galleryId, g.id), isNull(galleryPicks.sentAt)));
  if (g.stage === "peek") await db.update(galleries).set({ stage: "editing", picksSentAt: g.picksSentAt ?? now, updatedAt: now }).where(eq(galleries.id, g.id));
  const run = () => afterPicks(g.id, b, fresh.map((p) => p.itemId), picks.length, limit.total, now);
  try {
    after(run);
  } catch {
    void run();
  }
  return familyGallery(emailHash, galleryId, locale);
}

/** Copies the new picks into Their picks and emails the owner. Never throws. */
export async function afterPicks(galleryId: string, b: Booking, itemIds: string[], sentTotal: number, limit: number, at: Date): Promise<void> {
  const db = getDb();
  let folder = "not copied (see their card)";
  try {
    const [g] = await db.select().from(galleries).where(eq(galleries.id, galleryId)).limit(1);
    if (g?.clientFolderId) {
      const picks = await ensurePicksFolder(g.clientFolderId);
      if (picks.id !== g.picksFolderId) await db.update(galleries).set({ picksFolderId: picks.id, updatedAt: new Date() }).where(eq(galleries.id, g.id));
      const photos = await peekPhotos(g);
      await copyInto(picks.id, itemIds.map((id) => photos.find((p) => p.id === id)).filter((p): p is DrivePhoto => Boolean(p)).map((p) => ({ id: p.id, name: copyName(p) })));
      folder = `OneDrive › Tiny Humans/Clients/${g.folderName ?? "…"}/Their picks`;
    }
  } catch (err) {
    log.error("gallery", "Picks not copied", { error: err as Error, reference: b.bookingReference });
    await reportFailure("onedrive", `Picks not copied into Their picks: ${driveProblem(err)}`, { severity: "error", ref: b.bookingReference });
  }
  try {
    const mail = await internalPicksInEmail({
      reference: b.bookingReference,
      parentName: b.parentName,
      babyName: b.babyName,
      bundleName: b.packageName,
      sentNow: itemIds.length,
      sentTotal,
      limit,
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

/** For a photo request: is this item one of this family's sneak peek photos? With the gallery's watermark switch. */
export async function familyPhoto(emailHash: string, galleryId: string, itemId: string): Promise<{ watermark: boolean }> {
  const { g } = await owned(emailHash, galleryId);
  if (!(await peekPhotos(g)).some((p) => p.id === itemId)) throw new GalleryError("photo");
  return { watermark: g.watermark };
}
