import "server-only";
import { after } from "next/server";
import { and, asc, eq, inArray, isNotNull, isNull, lt, ne, or } from "drizzle-orm";
import { getDb, isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { bookingBabies, bookings, galleries, gallerySettings, type Booking, type GalleryRow } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";
import { reportFailure } from "@/lib/monitoring/report";
import { clientsFolder, countImages, createClientFolders, driveProblem, ensureSubfolders, getFolder, listClientFolders, renameFolder } from "./drive";
import { clientFolderName } from "./names";
import type { ClientFolderChoice, ClientGalleryView } from "./types";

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
 * Makes `Tiny Humans/Clients/<Baby name, or the parent's full name>/` with `Sneak peek` and `Finished pictures` inside,
 * once per booking (when it's confirmed: after the deposit is paid when there is one), and
 * saves the folder ids on the family's gallery row. Never throws. Skipped without a database or Microsoft settings,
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
      await db
        .update(galleries)
        .set({ clientFolderId: f.client.id, peekFolderId: f.peek.id, finalFolderId: f.final.id, folderName: f.client.name, folderSource: "made", folderError: null, updatedAt: new Date() })
        .where(eq(galleries.id, claimed.id));
      log.info("gallery", "Client folder made", { reference });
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

/** The daily check: tries again for confirmed families whose folder failed (never makes folders for older bookings). */
export async function retryClientFolders(now = new Date(), max = 10): Promise<number> {
  if (!isDatabaseConfigured() || !isMicrosoftConfigured()) return 0;
  try {
    const rows = await getDb()
      .select({ bookingId: galleries.bookingId })
      .from(galleries)
      .innerJoin(bookings, eq(bookings.id, galleries.bookingId))
      .where(and(isNull(galleries.clientFolderId), isNotNull(galleries.folderError), inArray(bookings.status, ["confirmed", "rescheduled"])))
      .orderBy(asc(galleries.folderTriedAt))
      .limit(max);
    for (const r of rows) await makeClientFolders(r.bookingId, now);
    return rows.length;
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
  const { peek, final } = await ensureSubfolders(folder.id);
  const now = new Date();
  const set = { clientFolderId: folder.id, peekFolderId: peek.id, finalFolderId: final.id, folderName: folder.name, folderSource: "linked", folderError: null, folderTriedAt: now, updatedAt: now };
  await db.insert(galleries).values({ bookingId: row.id, ...set }).onConflictDoUpdate({ target: galleries.bookingId, set });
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
    await db.update(galleries).set({ clientFolderId: null, peekFolderId: null, finalFolderId: null, picksFolderId: null, folderSource: null, folderError: "deleted in OneDrive", updatedAt: new Date() }).where(eq(galleries.id, g.id));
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
  const [enabled, g] = await Promise.all([galleryEnabled(), galleryOf(row.id).catch((err) => (isMissingTable(err) ? null : Promise.reject(err)))]);
  const base = { enabled, connected };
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
    return { ...base, folder: { state, name: client.name, webUrl: client.webUrl, peek: peek ? { webUrl: peek.webUrl, count } : null, error: peek ? null : "The Sneak peek folder is missing. Pick the folder again to add it back." } };
  } catch (err) {
    log.error("gallery", "Couldn't read the client folder", { error: err as Error, reference: row.bookingReference });
    return { ...base, folder: { state, name: g.folderName, webUrl: null, peek: null, error: driveProblem(err) } };
  }
}
