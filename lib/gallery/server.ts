import "server-only";
import { after } from "next/server";
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lte, lt, ne, or } from "drizzle-orm";
import { getDb, isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { bookingBabies, bookings, galleries, gallerySettings, photoExtraOrders, reviews, type Booking, type GalleryRow } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";
import { reportFailure } from "@/lib/monitoring/report";
import { hasMovie } from "@/lib/pricing/looks";
import { bookingRules } from "@/config/booking";
import { balanceDueCents, isPaid, resendGalleryEmail, reviewAskUrl, sendGalleryEmail, sendSneakPeekEmail } from "@/lib/booking/after-session";
import type { AppLocale } from "@/i18n/config";
import { BookingError } from "@/lib/booking/errors";
import { todayInZone } from "@/lib/booking/timezone";
import { extrasReadyEmail, galleryClosingEmail } from "@/lib/email";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { getSiteSettings } from "@/lib/settings/server";
import { secondAskFor } from "@/lib/waiver/server";
import { bookingPayUrl, extrasUrl } from "@/lib/payments/link";
import { photosLabelOf, termsFor } from "@/lib/booking/terms";
import { galleryPicks } from "@/lib/db/schema";
import { getExtrasSettings, markSentOrders } from "@/lib/photo-extras/server";
import { babiesFor } from "@/lib/booking/addons";
import { finalNotePreset } from "./note-preset";
import { cleanOrder, inOrder } from "./order";
import { emailMessages, fill } from "@/lib/email/messages";
import { galleryAndReviewText, galleryUrlFor } from "@/lib/gallery/link-text";
import { clientsFolder, copyInto, copyName, countImages, createClientFolders, downloadUrl, driveProblem, ensureSubfolders, ensureVideoFolder, getFolder, listClientFolders, listFolders, listPhotos, listVideos, newPicksFolderFor, picksFolderFor, recycle, renameFolder, type DriveFolder, type DrivePhoto } from "./drive";
import { closesAtAfterMore, closesAtFor, isClosed, remindFrom } from "./closing";
import { asParent, boughtFor, forgetPhotos, limitFor, numbersFor, paidUp, peekPhotos } from "./family";
import { bundlePhotos, choseAgain, extraPicks, numberForMore, pendingExtras, type PickLimit } from "./limit";
import { firstNameOf, hasSecond, isSplit, other, ownPicks, type Who } from "./parents";
import { emailSecond, twoFor } from "./second";
import { bwName, cleanableFolder, clientFolderName, PICKS_FOLDER } from "./names";
import { roundOfPick, roundsOf } from "./rounds";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView } from "./types";

/**
 * Client gallery, server side (brief 09). Session 1: the on/off switch and each family's OneDrive folders, made the
 * moment a booking is confirmed. OneDrive never blocks or fails a booking: folders are made after the confirmation,
 * failures go to the failure log and the family's card ("Make it now"), and the daily check tries again.
 */

/** Someone is making this family's folder right now: wait this long before trying again. */
const LEASE_MS = 2 * 60_000;

/** The "Client gallery" switch (/admin → Settings). Off until the owner turns it on (and before the migration). */
export async function galleryEnabled(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  try {
    const [row] = await getDb().select({ enabled: gallerySettings.enabled }).from(gallerySettings).where(eq(gallerySettings.id, 1)).limit(1);
    return row?.enabled ?? false;
  } catch (err) {
    if (!isMissingTable(err)) log.error("gallery", "Couldn't read the gallery switch", { error: err as Error });
    return false;
  }
}

/** The switch, for one family: a test family (owner, Dec 4) always gets the client gallery, so it can be tried first. */
const galleryOnFor = async (row: Booking) => row.isTest || (await galleryEnabled());

export async function setGalleryEnabled(enabled: boolean): Promise<boolean> {
  const now = new Date();
  await getDb().insert(gallerySettings).values({ id: 1, enabled, updatedAt: now }).onConflictDoUpdate({ target: gallerySettings.id, set: { enabled, updatedAt: now } });
  return enabled;
}

export async function galleryOf(bookingId: string): Promise<GalleryRow | null> {
  const [row] = await getDb().select().from(galleries).where(eq(galleries.bookingId, bookingId)).limit(1);
  return row ?? null;
}

async function folderNameFor(row: Booking): Promise<string> {
  const babies = await getDb().select({ name: bookingBabies.name }).from(bookingBabies).where(eq(bookingBabies.bookingId, row.id)).orderBy(asc(bookingBabies.position));
  return clientFolderName({ babyNames: babies.length ? babies.map((b) => b.name) : [row.babyName], parentName: row.parentName });
}

/**
 * Who gets a video folder (owner, Dec 12: "only the one who books that one"): a Tiny Life at Home booking whose bundle
 * still had the tiny movie when they booked (owner, Dec 20: no more movies; families who booked one keep it).
 */
const getsVideo = (row: Booking) => hasMovie(row.packageInclusions ?? []);

/**
 * The family's "Finalized video" folder, where the owner drags their edited video (owner, Dec 12). Made here when they
 * get a video and it isn't there (booked before this, another folder picked, deleted). Null for everyone else.
 */
async function videoFolderOf(row: Booking, g: GalleryRow): Promise<DriveFolder | null> {
  const folder = g.videoFolderId ? await getFolder(g.videoFolderId) : null;
  if (folder || !g.clientFolderId || !getsVideo(row)) return folder;
  const made = await ensureVideoFolder(g.clientFolderId);
  await getDb().update(galleries).set({ videoFolderId: made.id, updatedAt: new Date() }).where(eq(galleries.id, g.id));
  return made;
}

/** The same, never in the way of the other folders: a failure is reported and the daily check tries again. */
async function addVideoFolder(row: Booking, g: GalleryRow): Promise<void> {
  try {
    await videoFolderOf(row, g);
  } catch (err) {
    log.error("gallery", "Finalized video folder not made", { error: err as Error, reference: row.bookingReference });
    await reportFailure("onedrive", `Finalized video folder not made: ${driveProblem(err)}`, { severity: "error", ref: row.bookingReference });
  }
}

/**
 * Makes `Tiny Humans/Clients/<Baby name, or the parent's full name>/` with `Sneak peek` and `Finished pictures` inside
 * (and `Finalized video` for families who get one), once per booking (when it's confirmed: after the deposit is paid
 * when there is one), and saves the folder ids on the family's gallery row. Never throws. Skipped without a database or Microsoft settings,
 * for cancelled bookings, and while another attempt is running.
 */
export async function makeClientFolders(bookingId: string, now = new Date()): Promise<void> {
  if (!isDatabaseConfigured() || !isMicrosoftConfigured()) return;
  const db = getDb();
  let reference: string | null = null;
  try {
    const [row] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!row || row.status === "cancelled") return;
    reference = row.bookingReference;
    await db.insert(galleries).values({ bookingId }).onConflictDoNothing({ target: galleries.bookingId });
    // claim it: no folder yet, and no other attempt running (a failed attempt can be retried right away)
    const [claimed] = await db
      .update(galleries)
      .set({ folderTriedAt: now, folderError: null, updatedAt: now })
      .where(and(eq(galleries.bookingId, bookingId), isNull(galleries.clientFolderId), or(isNull(galleries.folderTriedAt), isNotNull(galleries.folderError), lt(galleries.folderTriedAt, new Date(now.getTime() - LEASE_MS)))))
      .returning({ id: galleries.id });
    if (!claimed) return;
    try {
      const f = await createClientFolders(await folderNameFor(row));
      const [made] = await db
        .update(galleries)
        .set({ clientFolderId: f.client.id, peekFolderId: f.peek.id, finalFolderId: f.final.id, roundFolders: f.rounds, folderName: f.client.name, folderSource: "made", folderError: null, updatedAt: new Date() })
        .where(eq(galleries.id, claimed.id))
        .returning();
      log.info("gallery", "Client folder made", { reference });
      await addVideoFolder(row, made);
    } catch (err) {
      const problem = driveProblem(err);
      await db.update(galleries).set({ folderError: problem, updatedAt: new Date() }).where(eq(galleries.id, claimed.id));
      log.error("gallery", "Client folder not made", { error: err as Error, reference });
      await reportFailure("onedrive", `Client folder not made: ${problem}`, { severity: "error", ref: reference });
    }
  } catch (err) {
    if (isMissingTable(err)) return; // the migration isn't there yet
    log.error("gallery", "Client folder step failed", { error: err as Error, reference });
    await reportFailure("onedrive", "Client folder step failed (database)", { severity: "error", ref: reference });
  }
}

/** Right after a booking is confirmed: make the folders once the response has gone out (never in the booking's way). */
export function scheduleClientFolders(bookingId: string): void {
  const run = () => makeClientFolders(bookingId);
  try {
    after(run);
  } catch {
    // outside a request (scripts): just run it
    void run();
  }
}

/**
 * The folder was named after the parent because the baby's name wasn't in yet (a request booking pays its deposit
 * before the family types it). Once the name is saved it becomes "Baby <name>", unless the owner renamed the folder
 * (then it's left as the owner named it). Only folders the site made. Never throws.
 */
export async function matchFolderName(bookingId: string): Promise<void> {
  if (!isDatabaseConfigured() || !isMicrosoftConfigured()) return;
  try {
    const db = getDb();
    const [[row], g] = await Promise.all([db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1), galleryOf(bookingId)]);
    if (!row || !g?.clientFolderId || g.folderSource !== "made" || !g.folderName) return;
    const wanted = await folderNameFor(row);
    // already named after it ("Baby Mateo", or "Baby Mateo 2" when the name was taken)
    if (g.folderName === wanted || (g.folderName.startsWith(`${wanted} `) && /^\d+$/.test(g.folderName.slice(wanted.length + 1)))) return;
    const live = await getFolder(g.clientFolderId);
    if (!live || live.name !== g.folderName) return; // deleted, or renamed by the owner
    const name = await renameFolder(g.clientFolderId, wanted);
    await db.update(galleries).set({ folderName: name, updatedAt: new Date() }).where(eq(galleries.id, g.id));
    log.info("gallery", "Client folder renamed after the baby's name", { reference: row.bookingReference });
  } catch (err) {
    if (!isMissingTable(err)) log.error("gallery", "Client folder rename failed", { error: err as Error });
  }
}

/** After the family saves their baby's name (pay page, prepare page): the folder's name follows, after the response. */
export function scheduleFolderName(bookingId: string): void {
  const run = () => matchFolderName(bookingId);
  try {
    after(run);
  } catch {
    void run();
  }
}

/**
 * The daily check: a folder that failed is tried again, and families booked before the client gallery get theirs
 * before their session (owner, Dec 4: "it does have the baby name so you should be able to create a folder for them"):
 * every confirmed session from today on that has none. Families who get a video and have no "Finalized video" folder
 * yet get it too (owner, Dec 12). Up to `max` of each per run. Never throws. Returns how many families it worked on.
 */
export async function retryClientFolders(now = new Date(), max = 10): Promise<number> {
  if (!isDatabaseConfigured() || !isMicrosoftConfigured()) return 0;
  try {
    const db = getDb();
    const active = inArray(bookings.status, ["confirmed", "rescheduled"]);
    const [failed, missing] = await Promise.all([
      db
        .select({ bookingId: galleries.bookingId })
        .from(galleries)
        .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
        .where(and(isNull(galleries.clientFolderId), isNotNull(galleries.folderError), active))
        .orderBy(asc(galleries.folderTriedAt))
        .limit(max),
      db
        .select({ bookingId: bookings.id })
        .from(bookings)
        .leftJoin(galleries, eq(galleries.bookingId, bookings.id))
        .where(and(isNull(galleries.id), active, gte(bookings.sessionDate, todayInZone(bookingRules.timeZone, now))))
        .orderBy(asc(bookings.sessionDate))
        .limit(max),
    ]);
    for (const r of [...failed, ...missing]) await makeClientFolders(r.bookingId, now);
    const noVideo = await db
      .select({ g: galleries, b: bookings })
      .from(galleries)
      .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
      .where(and(isNotNull(galleries.clientFolderId), isNull(galleries.videoFolderId), isNull(galleries.deliveredAt), active))
      .orderBy(asc(bookings.sessionDate));
    const waiting = noVideo.filter((r) => getsVideo(r.b)).slice(0, max);
    for (const { g, b } of waiting) await addVideoFolder(b, g);
    return failed.length + missing.length + waiting.length;
  } catch (err) {
    if (!isMissingTable(err)) log.error("gallery", "Folder retry failed", { error: err as Error });
    return 0;
  }
}

/** A problem the owner should read on the card (the message is for the owner). */
export class GalleryInputError extends Error {}

/**
 * "Change folder": the family's folder becomes an existing `Tiny Humans/Clients/*` folder (e.g. Baby David's, made by
 * hand). `Sneak peek` and `Finished pictures` are added inside it when missing. Nothing in OneDrive is moved or deleted.
 */
export async function linkClientFolder(row: Booking, folderId: string): Promise<void> {
  const folder = await getFolder(folderId);
  if (!folder) throw new GalleryInputError("That folder isn't in OneDrive any more. Pick another one.");
  if (folder.parentId !== (await clientsFolder())) throw new GalleryInputError("Pick a folder inside Tiny Humans/Clients.");
  const db = getDb();
  const [taken] = await db
    .select({ reference: bookings.bookingReference })
    .from(galleries)
    .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
    .where(and(eq(galleries.clientFolderId, folder.id), ne(galleries.bookingId, row.id)))
    .limit(1);
  if (taken) throw new GalleryInputError(`That folder already belongs to ${taken.reference}. Pick another one.`);
  const { peek, final, rounds } = await ensureSubfolders(folder.id);
  const now = new Date();
  const set = { clientFolderId: folder.id, peekFolderId: peek.id, finalFolderId: final.id, roundFolders: rounds, videoFolderId: null, folderName: folder.name, folderSource: "linked", folderError: null, folderTriedAt: now, updatedAt: now };
  const [linked] = await db.insert(galleries).values({ bookingId: row.id, ...set }).onConflictDoUpdate({ target: galleries.bookingId, set }).returning();
  await addVideoFolder(row, linked);
}

/**
 * "Make it now" on the card: makes the folders when they failed, were never made (bookings from before), or were
 * deleted in OneDrive. Throws a GalleryInputError with the reason when it still can't.
 */
export async function makeClientFoldersNow(row: Booking): Promise<void> {
  if (!isMicrosoftConfigured()) throw new GalleryInputError("The website can't reach OneDrive here (no Microsoft settings).");
  const db = getDb();
  const g = await galleryOf(row.id);
  if (g?.clientFolderId) {
    if (await getFolder(g.clientFolderId)) return;
    // deleted in OneDrive: forget it and make a new one
    await db.update(galleries).set({ clientFolderId: null, peekFolderId: null, finalFolderId: null, picksFolderId: null, newPicksFolderId: null, videoFolderId: null, folderSource: null, folderError: "deleted in OneDrive", updatedAt: new Date() }).where(eq(galleries.id, g.id));
  }
  await makeClientFolders(row.id);
  const now = await galleryOf(row.id);
  if (!now?.clientFolderId) throw new GalleryInputError(now?.folderError ?? "The folder wasn't made yet. Please try again in a minute.");
}

/** The folders on the owner's "Change folder" list. */
export async function clientFolderChoices(): Promise<ClientFolderChoice[]> {
  return (await listClientFolders()).map((f) => ({ id: f.id, name: f.name }));
}

/** The family's card: the switch, their folder now (live from OneDrive) and the sneak peek photo count. */
export async function clientGalleryView(row: Booking): Promise<ClientGalleryView> {
  const connected = isMicrosoftConfigured();
  const [enabled, g] = await Promise.all([galleryOnFor(row), galleryOf(row.id).catch((err) => (isMissingTable(err) ? null : Promise.reject(err)))]);
  const gallery = g ? await adminGallery(row, g) : null;
  const base = { enabled, connected, gallery };
  if (!g?.clientFolderId) {
    return { ...base, folder: { state: g?.folderError ? "failed" : "none", name: null, webUrl: null, peek: null, error: g?.folderError ?? null } };
  }
  const state = g.folderSource === "linked" ? "linked" : "made";
  if (!connected) return { ...base, folder: { state, name: g.folderName, webUrl: null, peek: null, error: "The website can't reach OneDrive here (no Microsoft settings)." } };
  await matchFolderName(row.id);
  try {
    const [client, peek] = await Promise.all([getFolder(g.clientFolderId), g.peekFolderId ? getFolder(g.peekFolderId) : null]);
    if (!client) return { ...base, folder: { state: "gone", name: g.folderName, webUrl: null, peek: null, error: "OneDrive can't find this folder any more (deleted?). Make a new one or pick another." } };
    const count = peek ? await countImages(peek.id).catch(() => null) : null;
    return { ...base, folder: { state, name: client.name, webUrl: client.webUrl, peek: peek ? { webUrl: peek.webUrl, count } : null, error: peek || g.cleanedUpAt ? null : "The Sneak peek folder is missing. Pick the folder again to add it back." } };
  } catch (err) {
    log.error("gallery", "Couldn't read the client folder", { error: err as Error, reference: row.bookingReference });
    return { ...base, folder: { state, name: g.folderName, webUrl: null, peek: null, error: driveProblem(err) } };
  }
}

/** The gallery part of the card: the number they can choose, the watermark switch, their picks and Their picks. */
/** Finished pictures right now (the owner may have just exported into it): never from the families' cache. */
const finishedNow = (g: GalleryRow): Promise<DrivePhoto[] | null> => (g.finalFolderId && isMicrosoftConfigured() ? listPhotos(g.finalFolderId).catch(() => null) : Promise.resolve(null));

/** "Finalized video" on the card (made now if it's missing): its link and what's in it. */
async function adminVideo(row: Booking, g: GalleryRow): Promise<AdminGalleryView["video"]> {
  if (!isMicrosoftConfigured()) return null;
  try {
    const folder = await videoFolderOf(row, g);
    if (!folder) return null;
    return { webUrl: folder.webUrl, files: (await listVideos(folder.id)).map((v) => ({ name: v.name, mp4: /\.(mp4|m4v)$/i.test(v.name) })) };
  } catch (err) {
    log.error("gallery", "Couldn't read the video folder", { error: err as Error, reference: row.bookingReference });
    return g.videoFolderId ? { webUrl: null, files: null } : null;
  }
}

/** Their review link for the text, or none once they left a review; a failed check only leaves it out. */
async function reviewLink(row: Booking): Promise<string | undefined> {
  try {
    return await reviewAskUrl(row);
  } catch (err) {
    log.error("gallery", "Couldn't check their review link", { error: err as Error, reference: row.bookingReference });
    return undefined;
  }
}

/**
 * "Copy gallery link" / "Text gallery link" (owner, Dec 17): their gallery in their language and a short text to send;
 * with `review` (their review link, once delivered), one text with both (owner, Dec 19).
 */
function linkFor(row: Booking, review?: string): AdminGalleryView["link"] {
  const url = galleryUrlFor(row);
  const t = emailMessages(row.locale).galleryLink;
  const name = row.parentName.split(" ")[0];
  const extras = extrasUrl(row.bookingReference, row.locale);
  return {
    url,
    sms: fill(t.smsBody, { name, url }),
    withReview: review ? galleryAndReviewText(row, review) : null,
    // "Then text them" after a Send (owner, Dec 20), in their language
    raw: fill(t.rawReady, { name, url }),
    extras: fill(t.extrasReady, { name, url }),
    // "Reopen sneak peek" (owner, Dec 19): the text that goes with each choice; {count} is filled in on the card
    reopen: { change: fill(t.reopenChange, { name, url }), more: fill(t.reopenMore, { name, url }), moreOne: fill(t.reopenMoreOne, { name, url }), pay: extras ? fill(t.reopenPay, { name, url: extras }) : null },
  };
}

/** The note written for them until the gallery is delivered: their babies' names, in their language (owner, Dec 17). */
async function notePresetFor(row: Booking): Promise<string> {
  const [babies, [review]] = await Promise.all([
    babiesFor([row.id]),
    getDb().select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, row.id)).limit(1),
  ]);
  return finalNotePreset(row.locale, babies.get(row.id) ?? [{ name: row.babyName ?? undefined, age: row.babyAge }], Boolean(review));
}

async function adminGallery(row: Booking, g: GalleryRow): Promise<AdminGalleryView> {
  const [limit, bought, terms, picks, finished, finalFolder, video, dueCents, paid, ask, notePreset, extrasSettings] = await Promise.all([
    limitFor(row, g),
    boughtFor(row.id),
    termsFor([row.id]),
    getDb().select().from(galleryPicks).where(eq(galleryPicks.galleryId, g.id)).orderBy(asc(galleryPicks.createdAt)),
    finishedNow(g),
    g.finalFolderId && isMicrosoftConfigured() ? getFolder(g.finalFolderId).catch(() => null) : null,
    adminVideo(row, g),
    balanceDueCents(row),
    isPaid(row.id),
    secondAskFor(row.id, g),
    g.deliveredAt ? null : notePresetFor(row),
    getExtrasSettings(),
  ]);
  let picksFolder: AdminGalleryView["picksFolder"] = null;
  if (g.picksFolderId && isMicrosoftConfigured()) {
    const f = await getFolder(g.picksFolderId).catch(() => null);
    const sent = picks.flatMap((p) => p.sentAt ?? []);
    const again = choseAgain(g.picksSentAt, sent) ? new Date(Math.min(...sent.map(Number))).toISOString() : null;
    picksFolder = { name: f?.name ?? PICKS_FOLDER, webUrl: f?.webUrl ?? null, again, count: f ? await countImages(f.id).catch(() => null) : null };
  }
  let newPicksFolder: AdminGalleryView["newPicksFolder"] = null;
  if (g.newPicksFolderId && isMicrosoftConfigured()) {
    const f = await getFolder(g.newPicksFolderId).catch(() => null);
    if (f) newPicksFolder = { name: f.name, webUrl: f.webUrl ?? null, count: await countImages(f.id).catch(() => null) };
  }
  const numbers = isSplit(g) ? await numbersFor(row, g) : null;
  const extra = new Set(numbers ? (["first", "second"] as const).flatMap((w) => extraPicks(numbers[w], ownPicks(picks, w, true))) : extraPicks(limit, picks));
  return {
    final: {
      count: finished?.length ?? null,
      webUrl: finalFolder?.webUrl ?? null,
      // all of them (up to 300), in the owner's order: he drags them into place on the card (owner, Dec 17)
      photos: inOrder(finished ?? [], g.finalOrder).slice(0, 300).map((p) => ({ id: p.id, name: p.name })),
      coverId: g.coverItemId,
      note: g.note,
      notePreset,
      deliveredAt: g.deliveredAt?.toISOString() ?? null,
      closesAt: g.closesAt?.toISOString() ?? null,
      extrasReadyAt: g.extrasReadyAt?.toISOString() ?? null,
      pending: g.deliveredAt ? pendingExtras(picks, [g.deliveredAt, g.extrasReadyAt]) : 0,
    },
    video,
    link: linkFor(row, g.deliveredAt ? await reviewLink(row) : undefined),
    roundFolders: g.roundFolders,
    cleanup: { at: g.cleanedUpAt?.toISOString() ?? null, can: !g.cleanedUpAt && Boolean(g.deliveredAt && g.clientFolderId) && isClosed(g) && isMicrosoftConfigured() },
    rounds: roundsOf(picks, g),
    balance: { dueCents, paid },
    bwTerms: extrasSettings ? { free: g.bwFree ?? extrasSettings.bwFree, priceCents: extrasSettings.bwPhotoCents } : null,
    stage: (isClosed(g) ? "closed" : g.stage) as AdminGalleryView["stage"],
    limit: { owner: g.pickLimit, bundle: bundlePhotos(photosLabelOf(row, terms[0])), extras: limit.extras, total: limit.total, full: limit.full, fullBought: bought.full },
    fullGallery: g.fullGallery,
    peekDownloads: g.peekDownloads,
    finalDownloads: g.finalDownloads,
    raw: { bought: bought.raw, readyAt: g.rawReadyAt?.toISOString() ?? null },
    watermark: g.watermark,
    payFirst: g.payFirst,
    finalWatermark: g.finalWatermark,
    finalOnly: g.finalOnly,
    sneakPeekSentAt: g.sneakPeekSentAt?.toISOString() ?? null,
    picksSentAt: g.picksSentAt?.toISOString() ?? null,
    secondAsk: ask && { answer: ask.answer, at: ask.at?.toISOString() ?? null, where: ask.where ?? null },
    picks: picks.map((p) => ({ id: p.itemId, name: p.fileName, sent: Boolean(p.sentAt), extra: extra.has(p), late: Boolean(p.sentAt && g.deliveredAt && p.sentAt > g.deliveredAt), bw: p.bw, who: p.who })),
    second: secondView(row, g, picks, limit, numbers),
    picksFolder,
    newPicksFolder,
  };
}

/** "Two parents" on their gallery screen (owner, Dec 27). */
function secondView(row: Booking, g: GalleryRow, picks: { who: Who; sentAt: Date | null }[], all: PickLimit, numbers: Record<Who, PickLimit> | null): AdminGalleryView["second"] {
  if (!hasSecond(g)) return null;
  const parent = (w: Who) => {
    const own = picks.filter((p) => p.who === w);
    const n = numbers?.[w] ?? all;
    return { name: firstNameOf(asParent(row, g, w).parentName), base: n.base, number: n.total, chosen: own.length, sent: own.filter((p) => p.sentAt).length };
  };
  const parents = { first: parent("first"), second: parent("second") };
  return { name: g.secondName, email: g.secondEmail, split: g.secondSplit, parents, canEmail: secondEmailNow(g, parents.second.sent), emailedAt: g.secondEmailedAt?.toISOString() ?? null, error: g.secondEmailError };
}

/** What "Email them" sends now: the sneak peek while they can choose, the gallery once it's delivered. */
function secondEmailNow(g: GalleryRow, sent: number): "peek" | "gallery" | null {
  const stage = isClosed(g) ? "closed" : g.stage;
  if (stage === "final") return "gallery";
  return stage === "peek" || (stage === "editing" && isSplit(g) && !sent) ? "peek" : null;
}

/** Their gallery, with its folder. `peek`: it needs the sneak peek too, which is gone once the folder was cleaned up. */
async function needGallery(row: Booking, need: { peek?: boolean } = {}): Promise<GalleryRow> {
  const g = await galleryOf(row.id);
  if (!g?.clientFolderId || (!g.peekFolderId && !g.cleanedUpAt)) throw new GalleryInputError("Their folder isn't there yet: make it (or pick one) first.");
  if (need.peek && g.cleanedUpAt) throw new GalleryInputError("Their folder was cleaned up: the sneak peek is in OneDrive's Recycle bin.");
  return g;
}

/** "Photos they can choose": the owner's number (null = back to the bundle's). Extra photos bought go on top. */
export async function setPickLimit(row: Booking, value: number | null): Promise<void> {
  const g = await needGallery(row, { peek: true });
  await getDb().update(galleries).set({ pickLimit: value, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** The finished photos' order, dragged on their card (owner, Dec 17): their gallery shows them that way. */
export async function setFinalOrder(row: Booking, ids: string[]): Promise<void> {
  const g = await needGallery(row);
  const photos = g.finalFolderId ? await listPhotos(g.finalFolderId) : [];
  if (!photos.length) throw new GalleryInputError("Finished pictures is empty: export the edited photos into it first.");
  await getDb().update(galleries).set({ finalOrder: cleanOrder(ids, photos), updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** "Watermark in the middle" on this family's sneak peek. */
export async function setWatermark(row: Booking, on: boolean): Promise<void> {
  const g = await needGallery(row);
  await getDb().update(galleries).set({ watermark: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** "Ask them to pay first" (owner, Dec 26): off e.g. when they paid by cash or Zelle, which the site can't see. */
export async function setPayFirst(row: Booking, on: boolean): Promise<void> {
  const g = await needGallery(row);
  await getDb().update(galleries).set({ payFirst: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** "Watermark until they pay" in "3 · Deliver" (owner, Dec 4): the logo on the finished photos while unpaid. */
export async function setFinalWatermark(row: Booking, on: boolean): Promise<void> {
  const g = await needGallery(row);
  await getDb().update(galleries).set({ finalWatermark: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** "Full edited gallery" (owner, Dec 15): they get every photo edited and don't choose (e.g. they paid by text). */
export async function setFullGallery(row: Booking, on: boolean): Promise<void> {
  const g = await needGallery(row);
  await getDb().update(galleries).set({ fullGallery: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** "Let them download the sneak peek" (owner, Dec 15): the original (RAW) files, from their gallery (once paid while "Ask them to pay first" is on). */
export async function setPeekDownloads(row: Booking, on: boolean): Promise<void> {
  const g = await needGallery(row, { peek: true });
  await getDb().update(galleries).set({ peekDownloads: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
  forgetPhotos(g.id);
}

/** "Let them download the finished photos" (owner, Dec 15): off = view only, even after they pay. */
export async function setFinalDownloads(row: Booking, on: boolean): Promise<void> {
  const g = await needGallery(row);
  await getDb().update(galleries).set({ finalDownloads: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/**
 * "Deliver on the new site instead" (owner, Dec 5): a family whose sneak peek went out with a Pixieset link gets their
 * finished photos on the new gallery. They chose on Pixieset, so the site doesn't ask them to choose. Back to Pixieset
 * only until their gallery is delivered.
 */
export async function setFinalOnly(row: Booking, on: boolean): Promise<void> {
  if (!(await galleryOnFor(row))) throw new GalleryInputError("Turn the client gallery on in Settings first.");
  const g = await needGallery(row);
  if (g.sneakPeekSentAt) throw new GalleryInputError("Their sneak peek went out on the new gallery, so they finish there.");
  if (!on && g.deliveredAt) throw new GalleryInputError("Their gallery is already delivered on the new site.");
  await getDb().update(galleries).set({ finalOnly: on, updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** The family's gallery page, in their language (or the one the owner picked for "Send it again"). */

/**
 * "Email the sneak peek": the email the owner sends today (thank-you, "choose your N favorites", photo extras, the pay
 * button while unpaid), now opening /gallery; the gallery opens on its sneak peek step.
 */
export async function emailSneakPeek(row: Booking): Promise<void> {
  if (!(await galleryOnFor(row))) throw new GalleryInputError("Turn the client gallery on in Settings first.");
  const g = await needGallery(row, { peek: true });
  const limit = await limitFor(row, g, "first");
  await sendSneakPeekEmail(row, galleryUrlFor(row), String(limit.total), g.payFirst, hasSecond(g) && !limit.full ? await twoFor(row, g, "second") : undefined);
  const now = new Date();
  await getDb()
    .update(galleries)
    .set({ stage: g.stage === "new" ? "peek" : g.stage, sneakPeekSentAt: now, updatedAt: now })
    .where(eq(galleries.id, g.id));
  // after the gallery opened, so their code works right away
  await emailSecond(row, g, { kind: "peek" });
}

/**
 * "Two parents" (owner, Dec 27): the second parent's name and email, and how they choose. Together, one list with the
 * family's number; split, each parent's own number (their total becomes "Photos they can choose"). Emails nobody: the
 * next gallery email goes to both, and "Email them" sends theirs now.
 */
export async function setSecondParent(row: Booking, o: { name: string; email: string; split: { first: number; second: number } | null }): Promise<void> {
  const g = await needGallery(row);
  const email = o.email.trim().toLowerCase();
  if (email === row.email.trim().toLowerCase()) throw new GalleryInputError(`That's ${firstNameOf(row.parentName)}'s own email. The second parent needs a different one.`);
  if (o.split && g.finalOnly) throw new GalleryInputError("They chose on Pixieset, so there are no photos to split here.");
  const [terms] = await termsFor([row.id]);
  const total = o.split ? o.split.first + o.split.second : null;
  if (total && total > 500) throw new GalleryInputError("500 photos at most, between the two of them.");
  const same = g.secondEmail === email;
  await getDb()
    .update(galleries)
    .set({
      secondName: o.name.trim(),
      secondEmail: email,
      secondSplit: Boolean(o.split),
      secondPickLimit: o.split?.second ?? null,
      // the bundle's number stays the bundle's
      ...(total ? { pickLimit: total === bundlePhotos(photosLabelOf(row, terms)) ? null : total } : {}),
      ...(same ? {} : { secondEmailedAt: null, secondEmailError: null }),
      updatedAt: new Date(),
    })
    .where(eq(galleries.id, g.id));
  // from split to together after one of them sent theirs: together one Send is enough, so nobody waits for the other
  if (!o.split && isSplit(g) && g.stage === "peek" && (await sentAny(g.id))) await startEditing(row);
}

const sentAny = async (galleryId: string) =>
  (await getDb().select({ id: galleryPicks.itemId }).from(galleryPicks).where(and(eq(galleryPicks.galleryId, galleryId), isNotNull(galleryPicks.sentAt))).limit(1)).length > 0;

/** Takes the second parent off: their email no longer opens the gallery. What they chose or bought stays with the family. */
export async function removeSecondParent(row: Booking): Promise<void> {
  const g = await needGallery(row);
  const db = getDb();
  await db.update(galleries).set({ secondName: null, secondEmail: null, secondSplit: false, secondPickLimit: null, secondEmailedAt: null, secondEmailError: null, updatedAt: new Date() }).where(eq(galleries.id, g.id));
  await Promise.all([
    db.update(galleryPicks).set({ who: "first" }).where(eq(galleryPicks.galleryId, g.id)),
    db.update(photoExtraOrders).set({ buyer: "first" }).where(eq(photoExtraOrders.bookingId, row.id)),
  ]);
  // the first one already sent theirs and was only waiting for the second
  if (g.stage === "peek" && (await sentAny(g.id))) await startEditing(row);
}

/** "Email Daniel": the email for where the gallery is now, e.g. a second parent added after the sneak peek went out. */
export async function emailSecondNow(row: Booking): Promise<void> {
  const g = await needGallery(row);
  if (!hasSecond(g)) throw new GalleryInputError("Add the second parent first.");
  const mine = await getDb().select({ sentAt: galleryPicks.sentAt }).from(galleryPicks).where(and(eq(galleryPicks.galleryId, g.id), eq(galleryPicks.who, "second")));
  const kind = secondEmailNow(g, mine.filter((p) => p.sentAt).length);
  if (!kind) throw new GalleryInputError("There's nothing to send them right now: they get the next gallery email with the first parent.");
  if (!(await emailSecond(row, g, { kind }))) throw new GalleryInputError(`The email to ${firstNameOf(g.secondName)} wasn't sent. Check the address and try again.`);
}

/** "Start editing now": they split the photos and one of them hasn't sent theirs. That one can still choose and send after. */
export async function startEditing(row: Booking): Promise<void> {
  const g = await needGallery(row, { peek: true });
  const [sent] = await getDb().select({ id: galleryPicks.itemId }).from(galleryPicks).where(and(eq(galleryPicks.galleryId, g.id), isNotNull(galleryPicks.sentAt))).limit(1);
  if (g.stage !== "peek" || !sent) throw new GalleryInputError("Nobody sent their picks yet.");
  const now = new Date();
  await getDb().update(galleries).set({ stage: "editing", picksSentAt: g.picksSentAt ?? now, updatedAt: now }).where(eq(galleries.id, g.id));
}

/**
 * "Reopen sneak peek" after delivery (owner, Dec 18): their finished gallery stays, and it offers `count` more photos
 * to choose from their sneak peek (with its watermark, as the switch says). They come in like extra photos: the Picks
 * email, copied into New picks (the ones to edit), then "Email them: your extra photos are ready". `who`: which parent
 * gets them, when they split the photos (owner, Dec 27).
 */
export async function reopenForMore(row: Booking, count: number, who: Who = "first"): Promise<void> {
  const g = await needGallery(row, { peek: true });
  // before delivery too (owner, Dec 19: one Reopen sneak peek): the extra ones go into Round 1 with the others
  if (g.stage !== "final" && g.stage !== "editing") throw new GalleryInputError("They haven't sent their picks yet: change how many they can choose in Settings.");
  if (g.finalOnly) throw new GalleryInputError("Their sneak peek was on Pixieset: there's nothing to choose here.");
  const db = getDb();
  const [limit, all] = await Promise.all([limitFor(row, g, who), db.select({ sentAt: galleryPicks.sentAt, who: galleryPicks.who }).from(galleryPicks).where(eq(galleryPicks.galleryId, g.id))]);
  const picks = ownPicks(all, who, isSplit(g));
  if (limit.full) throw new GalleryInputError("They have the full gallery: there's nothing to choose.");
  const value = numberForMore(limit, picks.filter((p) => p.sentAt).length, count);
  if (value == null) throw new GalleryInputError("That number doesn't work: try a smaller one.");
  // split: the other parent keeps their number
  const others = isSplit(g) ? (await limitFor(row, g, other(who))).base : 0;
  await db.update(galleries).set({ pickLimit: value + others, ...(isSplit(g) && who === "second" ? { secondPickLimit: value } : {}), updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/** "Reopen sneak peek": they can change their picks and send them again, into a new folder (nothing in OneDrive is removed). */
export async function unlockPicks(row: Booking): Promise<void> {
  const g = await needGallery(row, { peek: true });
  // delivered (their gallery shows the finished photos): only more photos, so those stay (owner, Dec 19)
  if (g.stage === "final" || g.stage === "closed") throw new GalleryInputError("Their gallery is delivered: choose more photos instead, so their finished photos stay.");
  const db = getDb();
  await db.update(galleryPicks).set({ sentAt: null }).where(eq(galleryPicks.galleryId, g.id));
  await db.update(galleries).set({ stage: "peek", updatedAt: new Date() }).where(eq(galleries.id, g.id));
}

/**
 * "Download their picks" (owner, Dec 18: his brother edits from the owner area, without OneDrive): OneDrive's
 * short-lived download addresses for the picks they sent, only those asked for. The browser fetches the files itself.
 */
export async function pickDownloads(row: Booking, itemIds: string[]): Promise<{ id: string; name: string; url: string }[]> {
  const g = await needGallery(row, { peek: true });
  const sent = (await getDb().select().from(galleryPicks).where(eq(galleryPicks.galleryId, g.id))).filter((p) => p.sentAt && itemIds.includes(p.itemId));
  if (!sent.length) throw new GalleryInputError("They haven't sent picks yet.");
  return Promise.all(sent.map(async (p) => ({ id: p.itemId, ...(await downloadUrl(p.itemId)) })));
}

/**
 * "Copy again": every pick sent before delivery into their picks folder, and the ones sent since delivery (or since
 * "your extra photos are ready") into New picks. A file already there is replaced.
 */
export async function copyPicksAgain(row: Booking): Promise<void> {
  const g = await needGallery(row, { peek: true });
  const db = getDb();
  const sent = (await db.select().from(galleryPicks).where(eq(galleryPicks.galleryId, g.id))).filter((p) => p.sentAt);
  if (!sent.length) throw new GalleryInputError("They haven't sent picks yet.");
  const photos = await peekPhotos(g);
  const copy = (folderId: string, list: typeof sent) =>
    copyInto(folderId, list.map((p) => ({ bw: p.bw, photo: photos.find((x) => x.id === p.itemId) ?? { id: p.itemId, name: p.fileName, section: null } })).map(({ bw, photo }) => ({ id: photo.id, name: bw ? bwName(copyName(photo)) : copyName(photo) })));
  const place = { clientFolderId: g.clientFolderId!, roundFolders: g.roundFolders };
  const before = sent.filter((p) => !g.deliveredAt || p.sentAt! <= g.deliveredAt);
  if (before.length) {
    const picks = await picksFolderFor({ ...place, picksFolderId: g.picksFolderId }, choseAgain(g.picksSentAt, before.map((p) => p.sentAt!)));
    if (picks.id !== g.picksFolderId) await db.update(galleries).set({ picksFolderId: picks.id, updatedAt: new Date() }).where(eq(galleries.id, g.id));
    await copy(picks.id, before);
  }
  const since = Math.max(g.deliveredAt?.getTime() ?? Infinity, g.extrasReadyAt?.getTime() ?? 0);
  const late = sent.filter((p) => p.sentAt!.getTime() > since);
  if (late.length) {
    const round = Math.max(2, ...late.map((p) => roundOfPick({ roundNo: p.roundNo, sentAt: p.sentAt! }, g.deliveredAt)));
    const folder = await newPicksFolderFor({ ...place, newPicksFolderId: g.newPicksFolderId }, false, round);
    if (folder.id !== g.newPicksFolderId) await db.update(galleries).set({ newPicksFolderId: folder.id, updatedAt: new Date() }).where(eq(galleries.id, g.id));
    await copy(folder.id, late);
  }
}

/** The cover and note the owner typed: a cover must be one of the finished photos (none = the first one). */
async function finalDetails(g: GalleryRow, cover: string | null, note: string) {
  const photos = g.finalFolderId ? await listPhotos(g.finalFolderId) : [];
  if (!photos.length) throw new GalleryInputError("Finished pictures is empty: export the edited photos into it first.");
  return { coverItemId: cover && photos.some((p) => p.id === cover) ? cover : null, note: note.trim().slice(0, 1000) || null };
}

/**
 * "Deliver" (owner, Dec 4: the owner exports the edited photos into Finished pictures, no links): the gallery shows
 * the finished photos, open 30 days from the first delivery. With `email`, the gallery email the owner sends today
 * (review, referral, pay button while unpaid, "Want more photos?") goes out, opening /gallery, with no PIN.
 */
export async function deliverGallery(row: Booking, o: { email: boolean; cover: string | null; note: string }): Promise<void> {
  if (!(await galleryOnFor(row))) throw new GalleryInputError("Turn the client gallery on in Settings first.");
  const g = await needGallery(row);
  const details = await finalDetails(g, o.cover, o.note);
  const now = new Date();
  const deliveredAt = g.deliveredAt ?? now;
  const closesAt = g.closesAt ?? closesAtFor(deliveredAt);
  await getDb()
    .update(galleries)
    .set({ ...details, stage: g.stage === "closed" ? "closed" : "final", deliveredAt, closesAt, updatedAt: now })
    .where(eq(galleries.id, g.id));
  forgetPhotos(g.id);
  await tickOrders(row);
  if (o.email) await emailGallery(row, true);
}

/** What they bought that this send covered gets Delivered ticked on their card in Leads (owner, Dec 20). Never throws. */
async function tickOrders(row: Booking): Promise<void> {
  try {
    const g = await galleryOf(row.id);
    if (g) await markSentOrders(row.id, { rawAt: g.rawReadyAt, deliveredAt: g.deliveredAt, extrasAt: g.extrasReadyAt });
  } catch (err) {
    if (isMissingTable(err)) return;
    log.error("gallery.orders", "Could not tick the photo extras as delivered", { error: err as Error });
    await reportFailure("booking", "Photo extras weren't marked delivered after a send: tick them on their card in Leads.", { severity: "error", ref: row.bookingReference });
  }
}

/** The gallery email (again, if it failed): the email the owner sends today, now opening their gallery. */
export async function emailGallery(row: Booking, justDelivered = false): Promise<void> {
  try {
    await sendGalleryEmail(row, galleryUrlFor(row));
  } catch (err) {
    const why = err instanceof BookingError ? err.message : "The email wasn't sent.";
    throw new GalleryInputError(justDelivered ? `Delivered: their gallery is open. ${why}` : why);
  } finally {
    // their own copy, also when the first parent's didn't go out
    const g = await galleryOf(row.id);
    if (g) await emailSecond(row, g, { kind: "gallery" });
  }
}

/** "Send the gallery email again" (owner, Dec 11): after it was sent, e.g. they can't find it; in English or Spanish. */
export async function emailGalleryAgain(row: Booking, locale: AppLocale): Promise<void> {
  const g = await needGallery(row);
  if (g.stage !== "final") throw new GalleryInputError("Deliver their gallery first.");
  try {
    await resendGalleryEmail(row, galleryUrlFor(row, locale), locale);
  } catch (err) {
    throw new GalleryInputError(err instanceof BookingError ? err.message : "The email wasn't sent.");
  }
  await emailSecond(row, g, { kind: "gallery", locale });
}

/** "Save changes" after delivery: the cover and the note. */
export async function saveFinal(row: Booking, o: { cover: string | null; note: string }): Promise<void> {
  const g = await needGallery(row);
  if (g.stage !== "final") throw new GalleryInputError("Deliver their gallery first.");
  await getDb().update(galleries).set({ ...(await finalDetails(g, o.cover, o.note)), updatedAt: new Date() }).where(eq(galleries.id, g.id));
  forgetPhotos(g.id);
}

/**
 * "Open 30 more days" (owner, Dec 4): 30 days from today when it already closed, or 30 more on top of the closing
 * date. They can sign in again (the family link works again too), and the "closes in 7 days" email goes out again
 * before the new date.
 */
export async function openMoreDays(row: Booking): Promise<void> {
  const g = await needGallery(row);
  if (!g.deliveredAt) throw new GalleryInputError("Deliver their gallery first.");
  const now = new Date();
  await getDb().update(galleries).set({ stage: "final", closesAt: closesAtAfterMore(g.closesAt, now), closingReminderSentAt: null, updatedAt: now }).where(eq(galleries.id, g.id));
}

/**
 * "Clean up the folder" (owner, Dec 19: once the gallery has closed, "leave only the finalized pictures"): moves the
 * sneak peek and their picks (every round) to OneDrive's Recycle bin, where they can be restored. Only folders right
 * inside the family's folder, by id or by the names the site gives them; Finished pictures, the video and anything
 * else stay. The owner only (checked by the route).
 */
export async function cleanUpFolder(row: Booking): Promise<void> {
  if (!isMicrosoftConfigured()) throw new GalleryInputError("The website can't reach OneDrive here (no Microsoft settings).");
  const g = await needGallery(row);
  if (!g.deliveredAt || !isClosed(g)) throw new GalleryInputError("Their gallery is still open: clean up the folder once it closes.");
  if (g.cleanedUpAt) return;
  const drop = new Set([g.peekFolderId, g.picksFolderId, g.newPicksFolderId]);
  const keep = new Set([g.finalFolderId, g.videoFolderId]);
  for (const f of await listFolders(g.clientFolderId!)) if (!keep.has(f.id) && (drop.has(f.id) || cleanableFolder(f.name))) await recycle(f.id);
  const now = new Date();
  await getDb().update(galleries).set({ peekFolderId: null, picksFolderId: null, newPicksFolderId: null, cleanedUpAt: now, updatedAt: now }).where(eq(galleries.id, g.id));
  forgetPhotos(g.id);
}

/**
 * Send → their extra photos (owner, Dec 4; one Send, Dec 20): after adding them to Finished pictures. Emails "your
 * extra photos are ready" (or not, when the owner only texts them), closes the round and ticks what they bought.
 */
export async function emailExtrasReady(row: Booking, email = true): Promise<void> {
  const g = await needGallery(row);
  if (g.stage !== "final") throw new GalleryInputError("Deliver their gallery first.");
  const now = new Date();
  if (email) {
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const mail = await extrasReadyEmail({ parentName: row.parentName, galleryUrl: galleryUrlFor(row), themeId, locale: row.locale });
    await sendEmail({ scope: "resend.gallery_extras", to: row.email, subject: mail.subject, html: mail.html, text: mail.text, attachments: mail.attachments, replyTo: emailConfig().notify, idempotencyKey: `gallery-extras/${g.id}/${now.getTime()}`, reference: row.bookingReference });
    await emailSecond(row, g, { kind: "extras" });
  }
  await getDb().update(galleries).set({ extrasReadyAt: now, updatedAt: now }).where(eq(galleries.id, g.id));
  forgetPhotos(g.id);
  await tickOrders(row);
}

/**
 * Send → RAW files (owner, Dec 15; one Send, Dec 20): turns on "Let them download the RAW files", emails "your RAW
 * files are ready" (or not, when the owner only texts them) and ticks what they bought. Their gallery must be open
 * (the sneak peek emailed, or delivered), so the button in the email signs them in.
 */
export async function sendRawFiles(row: Booking, email: boolean): Promise<void> {
  const g = await needGallery(row, { peek: true });
  if (g.stage === "new") throw new GalleryInputError("Their gallery isn't open yet: email the sneak peek (or deliver) first.");
  if (g.stage === "closed") throw new GalleryInputError("Their gallery is closed: open it 30 more days first.");
  const now = new Date();
  if (email) {
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const mail = await extrasReadyEmail({ kind: "raw", parentName: row.parentName, galleryUrl: galleryUrlFor(row), themeId, locale: row.locale });
    await sendEmail({ scope: "resend.gallery_raw", to: row.email, subject: mail.subject, html: mail.html, text: mail.text, attachments: mail.attachments, replyTo: emailConfig().notify, idempotencyKey: `gallery-raw/${g.id}/${now.getTime()}`, reference: row.bookingReference });
    await emailSecond(row, g, { kind: "raw" });
  }
  await getDb().update(galleries).set({ peekDownloads: true, rawReadyAt: now, updatedAt: now }).where(eq(galleries.id, g.id));
  if (!g.peekDownloads) forgetPhotos(g.id);
  await tickOrders(row);
}

/** "January 2, 2027" / "2 de enero de 2027" (Miami time). */
const longDate = (d: Date, locale: string) => d.toLocaleDateString(locale === "es" ? "es-US" : "en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });

/**
 * The daily check (brief 09, from the reminders cron): "Your gallery closes in 7 days" to each delivered family, once
 * (closing_reminder_sent_at; a failed send is tried again the next day), then galleries past day 30 become "closed".
 * Returns booking references only. Never throws.
 */
export async function sweepGalleries(now = new Date(), dryRun = false): Promise<{ reminded: string[]; closed: string[]; failed: string[] }> {
  const out = { reminded: [] as string[], closed: [] as string[], failed: [] as string[] };
  if (!isDatabaseConfigured()) return out;
  const db = getDb();
  try {
    const due = await db
      .select({ g: galleries, b: bookings })
      .from(galleries)
      .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
      .where(and(eq(galleries.stage, "final"), isNull(galleries.closingReminderSentAt), gt(galleries.closesAt, now), lte(galleries.closesAt, remindFrom(now)), ne(bookings.status, "cancelled")))
      .orderBy(asc(galleries.closesAt))
      .limit(50);
    const themeId = due.length && !dryRun ? await getSiteSettings().then((s) => s.themeId).catch(() => "default") : "default";
    for (const { g, b } of due) {
      if (dryRun) {
        out.reminded.push(b.bookingReference);
        continue;
      }
      // claim it, so two runs at once never send it twice
      const [claimed] = await db.update(galleries).set({ closingReminderSentAt: now }).where(and(eq(galleries.id, g.id), isNull(galleries.closingReminderSentAt))).returning({ id: galleries.id });
      if (!claimed) continue;
      try {
        const unpaid = !(await paidUp(b));
        const payUrl = unpaid ? bookingPayUrl(b.bookingReference, b.locale) : null;
        const mail = await galleryClosingEmail({
          parentName: b.parentName,
          date: longDate(g.closesAt!, b.locale),
          galleryUrl: galleryUrlFor(b),
          pay: payUrl ? { amountCents: await balanceDueCents(b), url: payUrl } : null,
          themeId,
          locale: b.locale,
        });
        await sendEmail({ scope: "resend.gallery_closing", to: b.email, subject: mail.subject, html: mail.html, text: mail.text, attachments: mail.attachments, replyTo: emailConfig().notify, idempotencyKey: `gallery-closing/${g.id}/${g.closesAt!.toISOString().slice(0, 10)}`, reference: b.bookingReference });
        await emailSecond(b, g, { kind: "closing", date: longDate(g.closesAt!, b.locale) });
        out.reminded.push(b.bookingReference);
      } catch (err) {
        await db.update(galleries).set({ closingReminderSentAt: null }).where(eq(galleries.id, g.id)).catch(() => undefined);
        log.error("gallery", "Closing reminder not sent", { error: err as Error, reference: b.bookingReference });
        await reportFailure("email", "A \"gallery closes in 7 days\" email wasn't sent (tried again tomorrow).", { severity: "error", ref: b.bookingReference });
        out.failed.push(b.bookingReference);
      }
    }
    const ended = and(eq(galleries.stage, "final"), lte(galleries.closesAt, now));
    const closed = dryRun
      ? await db.select({ reference: bookings.bookingReference }).from(galleries).innerJoin(bookings, eq(bookings.id, galleries.bookingId)).where(ended)
      : await db
          .update(galleries)
          .set({ stage: "closed", updatedAt: now })
          .from(bookings)
          .where(and(ended, eq(bookings.id, galleries.bookingId)))
          .returning({ reference: bookings.bookingReference });
    out.closed = closed.map((r) => r.reference);
  } catch (err) {
    if (!isMissingTable(err)) {
      log.error("gallery", "Gallery closing check failed", { error: err as Error });
      await reportFailure("cron", `The gallery closing check failed (${driveProblem(err)})`);
    }
  }
  return out;
}
