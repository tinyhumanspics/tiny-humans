/**
 * The family's OneDrive folder name (owner, Dec 3): "Baby " + the baby's name ("Baby Mateo"; twins "Baby Mia & Leo"),
 * or the parent's full name when there's no baby name yet ("Maria Lopez"). Pure: unit tested.
 * The folder id is what's stored, so the owner can rename the folder in OneDrive later.
 */

/** OneDrive refuses " * : < > ? / \ | and a name that ends with a dot or a space. */
export function safeFolderName(name: string): string {
  const clean = name
    .replace(/["*:<>?/\\|#%]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.\s]+$/, "")
    .slice(0, 100)
    .trim();
  return clean || "New family";
}

/** "mateo lopez" → "Mateo Lopez" (parents sometimes type names in lowercase); the rest stays as typed. */
const tidy = (s: string | null | undefined) =>
  (s ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase("en-US") + w.slice(1))
    .join(" ");

export function clientFolderName(b: { babyNames: (string | null | undefined)[]; parentName: string }): string {
  const names = b.babyNames.map(tidy).filter(Boolean);
  if (names.length === 1) return safeFolderName(`Baby ${names[0]}`);
  if (names.length > 1) return safeFolderName(`Baby ${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`);
  return safeFolderName(tidy(b.parentName));
}

/** "Baby Mateo", then "Baby Mateo 2", "Baby Mateo 3"… when a folder with that name is already there. */
export const numberedName = (name: string, n: number) => (n <= 1 ? name : `${name} ${n}`);

/**
 * Who the gallery welcomes: "Welcome, Mateo" (the baby), or with `family` "Welcome, Ana family". Tiny Life at Home is
 * a family video (owner, Dec 13), so there it's the name they typed for their movie, never the baby's: as typed when it
 * says "family" or is two words ("The Morales Family", "Los Morales"), "Morales" → "Morales family". Anything longer is a
 * title for the movie ("Our first week at home"), so it's the parent's first name, as when there's no baby name at all.
 */
export function welcomeName(b: { babyName: string | null; familyName: string | null; parentName: string; familyVideo: boolean }): { name: string; family: boolean } {
  const baby = b.babyName?.trim();
  if (baby && !b.familyVideo) return { name: baby, family: false };
  const typed = tidy(b.familyName);
  const words = typed.split(" ").length;
  if (/\b(family|familia)\b/i.test(typed) || words === 2) return { name: typed, family: false };
  return { name: typed && words === 1 ? typed : tidy(b.parentName).split(" ")[0], family: true };
}

/** A camera RAW file (see raw.ts). */
export const isRaw = (fileName: string) => /\.(arw|cr2|cr3|dng|nef|orf|raf|rw2)$/i.test(fileName);

/** The number under each sneak peek and finished photo (owner, Dec 18 and 19): its file name without the ending ("DSC01234.ARW" → "DSC01234"), so a family can tell us which one. */
export const photoRef = (fileName: string) => fileName.replace(/\.[a-z0-9]{1,5}$/i, "") || fileName;

/** The folders inside a family's OneDrive folder (the owner area lists them too, so they live here, not in drive.ts). */
/** A pick they want in black and white (owner, Dec 20), as its copy in Their picks is named: "DSC01234 B&W.ARW". */
export const bwName = (fileName: string) => fileName.replace(/(\.[^./]+)?$/, " B&W$1");

export const PEEK_FOLDER = "Sneak peek";
export const FINAL_FOLDER = "Finished pictures";
export const PICKS_FOLDER = "Their picks";
/** They chose again after "Reopen sneak peek" (owner, Dec 14): the new picks get their own folder, and the owner trashes the old one. */
export const UPDATED_PICKS_FOLDER = "Their picks updated";
/** Picks sent after delivery (owner, Dec 18: "Reopen sneak peek" on a finished gallery): their own folder, the ones to edit. */
export const NEW_PICKS_FOLDER = "New picks";
/** Only for families who get a video (owner, Dec 12: Tiny Life at Home); the owner drags the edited one in. */
export const VIDEO_FOLDER = "Finalized video";

/**
 * Folders for bookings from Dec 19 (owner: "having folders and stuff must feel easy"): numbered, so OneDrive lists them
 * in the order he works, and every round of picks gets its own folder inside "2 Their picks" (Round 1, Round 2…).
 */
export const NUMBERED_FOLDERS = { peek: "1 Sneak peek", picks: "2 Their picks", final: "3 Finished pictures", video: "4 Video" } as const;

/** A family's folder names: numbered (folders made from Dec 19) or as they were made before. */
export const folderNames = (numbered: boolean) => (numbered ? NUMBERED_FOLDERS : { peek: PEEK_FOLDER, picks: PICKS_FOLDER, final: FINAL_FOLDER, video: VIDEO_FOLDER });

/** A round's folder inside "2 Their picks". */
export const roundFolder = (n: number) => `Round ${n}`;

/** Their first picks once they changed them ("Reopen sneak peek"): kept, and nobody edits them. */
export const replacedFolder = (n: number) => `Round ${n} (replaced)`;

/**
 * The folders "Clean up the folder" moves to OneDrive's Recycle bin once a gallery has closed (owner, Dec 19: "leave
 * only the finalized pictures"): the sneak peek and every picks folder, by the names the site gives them. Finished
 * pictures, the video and anything else in their folder stay.
 */
export const cleanableFolder = (name: string) => {
  const base = name.trim().replace(/ \d+$/, "").toLowerCase();
  return [PEEK_FOLDER, NUMBERED_FOLDERS.peek, PICKS_FOLDER, NUMBERED_FOLDERS.picks, UPDATED_PICKS_FOLDER, NEW_PICKS_FOLDER].some((n) => n.toLowerCase() === base);
};
