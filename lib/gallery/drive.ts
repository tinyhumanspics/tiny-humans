import "server-only";
import { GraphAuthError } from "@/lib/microsoft/auth";
import { microsoftConfig } from "@/lib/microsoft/config";
import { GraphError, graphFetch } from "@/lib/microsoft/graph";
import { numberedName } from "./names";

/**
 * The Tiny Humans OneDrive (brief 09), through the Microsoft app the site already uses for Outlook (app-only token,
 * Files.ReadWrite.All). Everything lives in `Tiny Humans/Clients/<family>/` of the OUTLOOK_MAILBOX user's OneDrive.
 * We keep item ids, never paths, so the owner can rename or move folders. Photos are never copied out of OneDrive.
 */
export const CLIENTS_PATH = ["Tiny Humans", "Clients"] as const;
export const PEEK_FOLDER = "Sneak peek";
export const FINAL_FOLDER = "Finished pictures";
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
  parentReference?: { id?: string };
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

let clientsId: string | null = null;

/** `Tiny Humans/Clients`, made the first time if it's missing. */
export async function clientsFolder(): Promise<string> {
  if (clientsId) return clientsId;
  let parent: string | "root" = "root";
  for (const name of CLIENTS_PATH) parent = (await ensureFolder(parent, name)).id;
  clientsId = parent;
  return parent;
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
}

/** `Clients/<name>` (or "<name> 2", "<name> 3"… when taken) with `Sneak peek` and `Finished pictures` inside. */
export async function createClientFolders(name: string): Promise<FamilyFolders> {
  const client = await inClients(async (parent) => {
    for (let n = 1; n <= 30; n++) {
      const made = await createFolder(parent, numberedName(name, n));
      if (made) return made;
    }
    throw new GraphError(409, "nameAlreadyExists", "Too many client folders with this name");
  });
  return { client: toFolder(client), ...(await ensureSubfolders(client.id)) };
}

/** The two folders inside a family's folder (made when missing, e.g. a folder the owner made by hand). */
export async function ensureSubfolders(clientFolderId: string): Promise<{ peek: DriveFolder; final: DriveFolder }> {
  const peek = await ensureFolder(clientFolderId, PEEK_FOLDER);
  const final = await ensureFolder(clientFolderId, FINAL_FOLDER);
  return { peek: toFolder(peek), final: toFolder(final) };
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
  let next: string | undefined = `${drive()}/items/${encodeURIComponent(folderId)}/children?$select=id,name,webUrl,folder,file,parentReference&$top=999`;
  for (let page = 0; next && page < 20; page++) {
    const res: { value: RawItem[]; "@odata.nextLink"?: string } = await graphFetch(next, { scope: SCOPE });
    out.push(...res.value);
    next = res["@odata.nextLink"];
  }
  return out;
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
const isImage = (i: { name: string; file?: { mimeType?: string } }) => Boolean(i.file) && (i.file?.mimeType?.startsWith("image/") || IMAGE_EXT.test(i.name));

/** How many photos are in a folder (subfolders count too: the gallery's sections live there). */
export async function countImages(folderId: string): Promise<number> {
  const items = await children(folderId);
  let n = items.filter(isImage).length;
  for (const sub of items.filter((i) => i.folder).slice(0, 10)) n += (await children(sub.id)).filter(isImage).length;
  return n;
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
