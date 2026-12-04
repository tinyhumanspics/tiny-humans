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
