import "server-only";
import { GraphAuthError } from "@/lib/microsoft/auth";
import { microsoftConfig } from "@/lib/microsoft/config";
import { GraphError, graphFetch } from "@/lib/microsoft/graph";
import { FINAL_FOLDER, isRaw, NEW_PICKS_FOLDER, numberedName, PEEK_FOLDER, PICKS_FOLDER, replacedFolder, roundFolder, UPDATED_PICKS_FOLDER, VIDEO_FOLDER } from "./names";
import { developed, findPreview } from "./raw";

/**
 * The Tiny Humans OneDrive (brief 09), through the Microsoft app the site already uses for Outlook (app-only token,
 * Files.ReadWrite.All). Everything lives in `Tiny Humans/Clients/<family>/` of MICROSOFT_ACCOUNT's OneDrive (lib/microsoft/config.ts).
 * We keep item ids, never paths, so the owner can rename or move folders. Photos are never copied out of OneDrive.
 */
export const CLIENTS_PATH = ["Tiny Humans", "Clients"] as const;
const WAIVERS_PATH = ["Tiny Humans", "Waivers"] as const;
const SCOPE = "gallery.drive";

export interface DriveFolder {
  id: string;
  name: string;
  webUrl: string | null;
  parentId: string | null;
}

interface RawItem {
  id: string;
  name: string;
  webUrl?: string;
  folder?: { childCount?: number };
  file?: { mimeType?: string };
  size?: number;
  parentReference?: { id?: string; driveId?: string };
}

const drive = () => `/users/${encodeURIComponent(microsoftConfig().mailbox)}/drive`;
const toFolder = (i: RawItem): DriveFolder => ({ id: i.id, name: i.name, webUrl: i.webUrl ?? null, parentId: i.parentReference?.id ?? null });
const isMissing = (err: unknown) => err instanceof GraphError && err.status === 404;
const isTaken = (err: unknown) => err instanceof GraphError && err.status === 409;

async function childByName(parentId: string | "root", name: string): Promise<RawItem | null> {
  const base = parentId === "root" ? `${drive()}/root` : `${drive()}/items/${encodeURIComponent(parentId)}`;
  try {
    return await graphFetch<RawItem>(`${base}:/${encodeURIComponent(name)}?$select=id,name,webUrl,folder,parentReference`, { scope: SCOPE });
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

/** A new folder; null when the name is already taken there. */
async function createFolder(parentId: string | "root", name: string): Promise<RawItem | null> {
  const base = parentId === "root" ? `${drive()}/root` : `${drive()}/items/${encodeURIComponent(parentId)}`;
  try {
    return await graphFetch<RawItem>(`${base}/children`, {
      method: "POST",
      scope: SCOPE,
      body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
    });
  } catch (err) {
    if (isTaken(err)) return null;
    throw err;
  }
}

/** The folder with this name inside the parent, made if it isn't there yet. */
async function ensureFolder(parentId: string | "root", name: string): Promise<RawItem> {
  const found = await childByName(parentId, name);
  if (found?.folder) return found;
  if (found) throw new GraphError(409, "notAFolder", `"${name}" is a file, not a folder`);
  // made by someone else in the meantime: read it again
  return (await createFolder(parentId, name)) ?? (await childByName(parentId, name))!;
}

/** A new folder there: "<name>", or "<name> 2", "<name> 3"… when the name is taken. */
async function createNumbered(parentId: string, name: string): Promise<RawItem> {
  for (let n = 1; n <= 30; n++) {
    const made = await createFolder(parentId, numberedName(name, n));
    if (made) return made;
  }
  throw new GraphError(409, "nameAlreadyExists", `Too many folders named "${name}"`);
}

/** A family's gallery folders as the site keeps them. `roundFolders`: made from Dec 19 (Their picks › Round N). */
interface PicksPlace {
  clientFolderId: string;
  roundFolders: boolean;
}

/**
 * Where a family's picks go (Round 1): the folder they already have; else "Their picks › Round 1" (before Dec 19:
 * "Their picks"). When they chose `again`, the old Round 1 becomes "Round 1 (replaced)" and a new Round 1 is made
 * (before Dec 19: a new "Their picks updated"). Nothing is removed.
 */
export async function picksFolderFor(g: PicksPlace & { picksFolderId: string | null }, again: boolean): Promise<DriveFolder> {
  const current = g.picksFolderId ? await getFolder(g.picksFolderId) : null;
  if (current) return current;
  if (!g.roundFolders) return toFolder(await (again ? createNumbered(g.clientFolderId, UPDATED_PICKS_FOLDER) : ensureFolder(g.clientFolderId, PICKS_FOLDER)));
  const parent = await ensureFolder(g.clientFolderId, PICKS_FOLDER);
  if (again) {
    const old = await childByName(parent.id, roundFolder(1));
    if (old?.folder) await renameFolder(old.id, replacedFolder(1));
  }
  return toFolder(await ensureFolder(parent.id, roundFolder(1)));
}

/**
 * Where picks sent after delivery go: the folder of the round they're in now; a new one when these are the `first` of
 * a round (since delivery, or since "your extra photos are ready") or it's gone: "Their picks › Round N" (before
 * Dec 19: "New picks", then "New picks 2"…). Older rounds' folders never change.
 */
export async function newPicksFolderFor(g: PicksPlace & { newPicksFolderId: string | null }, first: boolean, round: number): Promise<DriveFolder> {
  const current = !first && g.newPicksFolderId ? await getFolder(g.newPicksFolderId) : null;
  if (current) return current;
  if (!g.roundFolders) return toFolder(await createNumbered(g.clientFolderId, NEW_PICKS_FOLDER));
  const parent = await ensureFolder(g.clientFolderId, PICKS_FOLDER);
  return toFolder(await ensureFolder(parent.id, roundFolder(round)));
}

/** The "Finalized video" folder inside the folder of a family who gets a video. */
export async function ensureVideoFolder(clientFolderId: string): Promise<DriveFolder> {
  return toFolder(await ensureFolder(clientFolderId, VIDEO_FOLDER));
}

/** A folder at the top of the OneDrive, made (with the ones above it) if it's missing. */
async function folderAt(path: readonly string[]): Promise<string> {
  let parent: string | "root" = "root";
  for (const name of path) parent = (await ensureFolder(parent, name)).id;
  return parent;
}

let clientsId: string | null = null;

/** `Tiny Humans/Clients`, made the first time if it's missing. */
export const clientsFolder = async (): Promise<string> => (clientsId ??= await folderAt(CLIENTS_PATH));

/**
 * A signed waiver's PDF in `Tiny Humans/Waivers` (owner, Dec 29). With its `fileId` the same file gets the new name first
 * (it says what he can post), then the new pages; deleted in OneDrive, or never saved: a new file. Returns the file's id.
 */
export async function saveWaiverFile(fileId: string | null, name: string, pdf: Buffer): Promise<string> {
  const put = (path: string) => graphFetch<RawItem>(path, { method: "PUT", scope: SCOPE, headers: { "content-type": "application/pdf" }, body: new Uint8Array(pdf) });
  if (fileId) {
    const item = `${drive()}/items/${encodeURIComponent(fileId)}`;
    try {
      await graphFetch(item, { method: "PATCH", scope: SCOPE, body: JSON.stringify({ name }) });
      await put(`${item}/content`);
      return fileId;
    } catch (err) {
      if (!isMissing(err)) throw err;
    }
  }
  return (await put(`${drive()}/items/${encodeURIComponent(await folderAt(WAIVERS_PATH))}:/${encodeURIComponent(name)}:/content`)).id;
}

/** Runs with the Clients folder id; if OneDrive lost it (deleted or moved), finds or makes it again and retries once. */
async function inClients<T>(fn: (clients: string) => Promise<T>): Promise<T> {
  try {
    return await fn(await clientsFolder());
  } catch (err) {
    if (!isMissing(err) || !clientsId) throw err;
    clientsId = null;
    return fn(await clientsFolder());
  }
}

export interface FamilyFolders {
  client: DriveFolder;
  peek: DriveFolder;
  final: DriveFolder;
  /** Their picks get a folder per round (Their picks › Round N). */
  rounds: boolean;
}

/** `Clients/<name>` (or "<name> 2", "<name> 3"… when taken) with `Sneak peek` and `Finished pictures` inside. */
export async function createClientFolders(name: string): Promise<FamilyFolders> {
  const client = await inClients((parent) => createNumbered(parent, name));
  return { client: toFolder(client), ...(await ensureSubfolders(client.id)) };
}

/**
 * The sneak peek and finished pictures folders inside a family's folder, made when missing (e.g. a folder the owner made
 * by hand). `rounds` is false only for a folder from before Dec 19 whose "Their picks" holds the photos themselves.
 */
export async function ensureSubfolders(clientFolderId: string): Promise<{ peek: DriveFolder; final: DriveFolder; rounds: boolean }> {
  const peek = await ensureFolder(clientFolderId, PEEK_FOLDER);
  const final = await ensureFolder(clientFolderId, FINAL_FOLDER);
  const picks = await childByName(clientFolderId, PICKS_FOLDER);
  const rounds = !picks?.folder || Boolean((await childByName(picks.id, roundFolder(1)))?.folder);
  return { peek: toFolder(peek), final: toFolder(final), rounds };
}

/** Renames a folder; tries "<name> 2", "<name> 3"… when the name is taken. Returns the name it got. */
export async function renameFolder(id: string, name: string): Promise<string> {
  for (let n = 1; n <= 30; n++) {
    const next = numberedName(name, n);
    try {
      await graphFetch<RawItem>(`${drive()}/items/${encodeURIComponent(id)}`, { method: "PATCH", scope: SCOPE, body: JSON.stringify({ name: next }) });
      return next;
    } catch (err) {
      if (!isTaken(err)) throw err;
    }
  }
  throw new GraphError(409, "nameAlreadyExists", "Too many client folders with this name");
}

/** A folder by id (null when it was deleted). */
export async function getFolder(id: string): Promise<DriveFolder | null> {
  try {
    const item = await graphFetch<RawItem>(`${drive()}/items/${encodeURIComponent(id)}?$select=id,name,webUrl,folder,parentReference`, { scope: SCOPE });
    return item.folder ? toFolder(item) : null;
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

async function children(folderId: string): Promise<RawItem[]> {
  const out: RawItem[] = [];
  let next: string | undefined = `${drive()}/items/${encodeURIComponent(folderId)}/children?$select=id,name,size,webUrl,folder,file,parentReference&$top=999`;
  for (let page = 0; next && page < 20; page++) {
    const res: { value: RawItem[]; "@odata.nextLink"?: string } = await graphFetch(next, { scope: SCOPE });
    out.push(...res.value);
    next = res["@odata.nextLink"];
  }
  return out;
}

/** The folders inside a folder, A to Z. */
export async function listFolders(parentId: string): Promise<DriveFolder[]> {
  return (await children(parentId)).filter((i) => i.folder).map(toFolder).sort(byName);
}

/** Moves a file or folder to OneDrive's Recycle bin, where it can be restored (gone already: nothing to do). */
export async function recycle(id: string): Promise<void> {
  try {
    await graphFetch(`${drive()}/items/${encodeURIComponent(id)}`, { method: "DELETE", scope: SCOPE });
  } catch (err) {
    if (!isMissing(err)) throw err;
  }
}

/** The family folders in `Tiny Humans/Clients`, A to Z (the owner's "Change folder" list). */
export async function listClientFolders(): Promise<DriveFolder[]> {
  const items = await inClients(children);
  return items
    .filter((i) => i.folder)
    .map(toFolder)
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" }));
}

const IMAGE_EXT = /\.(jpe?g|png|heic|heif|webp|tiff?)$/i;
const isImage = (i: { name: string; file?: { mimeType?: string } }) => Boolean(i.file) && !isRaw(i.name) && (i.file?.mimeType?.startsWith("image/") || IMAGE_EXT.test(i.name));
const bare = (name: string) => name.replace(/\.[^.]+$/, "").toLowerCase();

/** The photos among a folder's files, A to Z. `raw`: the camera's RAW files too, unless the same photo is there as a JPG. */
function photosIn(items: RawItem[], raw: boolean): RawItem[] {
  const images = items.filter(isImage);
  const have = new Set(images.map((i) => bare(i.name)));
  return [...images, ...(raw ? items.filter((i) => i.file && isRaw(i.name) && !have.has(bare(i.name))) : [])].sort(byName);
}

/** How many photos are in a folder, RAW files too (subfolders count too: the gallery's sections live there). */
export async function countImages(folderId: string): Promise<number> {
  return (await listPhotos(folderId, true)).length;
}

export interface DrivePhoto {
  id: string;
  name: string;
  /** The subfolder it's in (the gallery's sections: "Baby", "Family"…), or null when it's in the folder itself. */
  section: string | null;
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" });

/**
 * The photos in a folder and in its subfolders (sections), A to Z by file name; sections in folder-name order.
 * `raw`: RAW files count as photos (the sneak peek; never the finished photos, which families download).
 */
export async function listPhotos(folderId: string, raw = false): Promise<DrivePhoto[]> {
  const items = await children(folderId);
  const top = photosIn(items, raw).map((i) => ({ id: i.id, name: i.name, section: null }));
  const subs = items.filter((i) => i.folder).sort(byName).slice(0, 10);
  const inSubs = await Promise.all(subs.map(async (sub) => photosIn(await children(sub.id), raw).map((i) => ({ id: i.id, name: i.name, section: sub.name }))));
  return [...top, ...inSubs.flat()];
}

export interface DriveVideo {
  id: string;
  name: string;
  /** In bytes (0 = OneDrive didn't say). */
  size: number;
}

const VIDEO_EXT = /\.(mp4|m4v|mov|webm)$/i;
const isVideo = (i: RawItem) => Boolean(i.file) && (i.file?.mimeType?.startsWith("video/") || VIDEO_EXT.test(i.name));

/** The edited videos in a family's "Finalized video" folder, A to Z (almost always one). */
export async function listVideos(folderId: string): Promise<DriveVideo[]> {
  return (await children(folderId)).filter(isVideo).sort(byName).map((i) => ({ id: i.id, name: i.name, size: i.size ?? 0 }));
}

/** OneDrive's own resized copy of a photo (or a still from a video): "large" (800 px long side, for the wall) or "c1600x1600" (full screen). */
export async function thumbnailBytes(itemId: string, size: "medium" | "large" | "c1600x1600"): Promise<Buffer> {
  const res = await graphFetch<{ value: Record<string, { url?: string }>[] }>(`${drive()}/items/${encodeURIComponent(itemId)}/thumbnails?select=${size}`, { scope: SCOPE });
  const url = res.value?.[0]?.[size]?.url;
  if (!url) throw new GraphError(404, "noThumbnail", "No thumbnail for this item");
  let img: Response;
  try {
    img = await fetch(url, { cache: "no-store" });
  } catch {
    throw new GraphError(0, "NetworkError", "Could not download the thumbnail");
  }
  if (!img.ok) throw new GraphError(img.status, "thumbnailDownload", "Could not download the thumbnail");
  return Buffer.from(await img.arrayBuffer());
}

const LONG_SIDE = { medium: 176, large: 800, c1600x1600: 1600 } as const;
const HEAD_BYTES = 1_000_000;

/** A RAW photo as a JPEG: the one the camera saved inside it (see raw.ts), or OneDrive's own copy when there's none. */
export async function rawPhotoBytes(itemId: string, size: keyof typeof LONG_SIDE): Promise<Buffer> {
  const { url } = await downloadUrl(itemId);
  const piece = async (from: number, length: number) => {
    let res: Response;
    try {
      res = await fetch(url, { cache: "no-store", headers: { range: `bytes=${from}-${from + length - 1}` } });
    } catch {
      throw new GraphError(0, "NetworkError", "Could not read the RAW photo");
    }
    if (res.status !== 206) throw new GraphError(res.status, "rawDownload", "Could not read the RAW photo");
    return Buffer.from(await res.arrayBuffer());
  };
  const head = await piece(0, HEAD_BYTES);
  const found = findPreview(head);
  if (!found) return thumbnailBytes(itemId, size);
  const jpeg = found.at + found.length <= head.length ? head.subarray(found.at, found.at + found.length) : await piece(found.at, found.length);
  return developed(jpeg, found.turn, LONG_SIDE[size]);
}

/**
 * A finished photo's or video's full-size file: OneDrive's short-lived, pre-authenticated download address (a browser can
 * fetch or play it directly, no sign-in, for about an hour). Only a family's own finished files; see downloadsFor().
 */
export async function downloadUrl(itemId: string): Promise<{ name: string; url: string }> {
  const item = await graphFetch<RawItem & { "@microsoft.graph.downloadUrl"?: string }>(`${drive()}/items/${encodeURIComponent(itemId)}?select=id,name,@microsoft.graph.downloadUrl`, { scope: SCOPE });
  const url = item["@microsoft.graph.downloadUrl"];
  if (!url) throw new GraphError(404, "noDownloadUrl", "No download address for this item");
  return { name: item.name, url };
}

/** The name a pick gets in Their picks: a photo from a section folder says which ("Family - IMG_4001.jpg"). */
export const copyName = (p: { name: string; section: string | null }) => (p.section ? `${p.section} - ${p.name}` : p.name);

/**
 * Copies photos into a folder (the family's "Their picks"), replacing a file with the same name (so "Copy again" makes
 * no duplicates). OneDrive does the copy by itself (202 Accepted), inside the same OneDrive: nothing leaves it.
 */
export async function copyInto(folderId: string, items: { id: string; name: string }[]): Promise<number> {
  const target = await graphFetch<RawItem>(`${drive()}/items/${encodeURIComponent(folderId)}?$select=id,parentReference`, { scope: SCOPE });
  const driveId = target.parentReference?.driveId;
  let ok = 0;
  for (const item of items) {
    await graphFetch(`${drive()}/items/${encodeURIComponent(item.id)}/copy?@microsoft.graph.conflictBehavior=replace`, {
      method: "POST",
      scope: SCOPE,
      body: JSON.stringify({ parentReference: { id: folderId, ...(driveId ? { driveId } : {}) }, name: item.name }),
    });
    ok++;
  }
  return ok;
}

/** What the owner reads when OneDrive fails (no customer data, no secrets). */
export function driveProblem(err: unknown): string {
  if (err instanceof GraphAuthError) return "Microsoft sign-in failed (check the MICROSOFT_* settings in Vercel).";
  if (err instanceof GraphError) {
    if (err.status === 401 || err.status === 403) return "The website isn't allowed into OneDrive (Entra: Files.ReadWrite.All + Grant admin consent).";
    if (err.status === 404) return "OneDrive couldn't find the folder.";
    if (err.status === 0) return "Couldn't reach OneDrive.";
    return `OneDrive said no (${err.status}${err.code ? ` ${err.code}` : ""}).`;
  }
  return "Something went wrong talking to OneDrive.";
}
