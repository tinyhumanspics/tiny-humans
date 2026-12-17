/**
 * A bundle's looks (owner, Nov 24), written in its description in /admin → Pricing, one per line: first how many
 * ("2 looks"), then each look ("Little Nest: a second backdrop with a prop, like a basket or tiny bed"). The name before
 * the colon shows in bold. A one-line description is just one line.
 */
export interface BundleLooks {
  /** "2 looks" / "2 estilos"; null when the description is a single line. */
  title: string | null;
  items: { name: string | null; text: string }[];
}

/** A name before a colon, if it's short enough to be one ("Cozy Wrap"); otherwise the line has no name. */
const NAME_MAX = 40;

export function looksOf(description?: string | null): BundleLooks | null {
  const lines = (description ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const [first, ...rest] = lines;
  const title = rest.length && !first.includes(":") ? first : null;
  const items = (title ? rest : lines).map((line) => {
    const at = line.indexOf(":");
    return at > 0 && at <= NAME_MAX ? { name: line.slice(0, at).trim(), text: line.slice(at + 1).trim() } : { name: null, text: line };
  });
  return { title, items };
}

/** The feature line that counts setups or looks ("2 setups", "1 look", "3 escenarios"): the looks replace it on screen. */
const COUNT_LINE = /^\s*\d+\s*(?:looks?|set-?ups?|montajes?|escenarios?|estilos?)\b/i;
export const isLooksCount = (feature: string) => COUNT_LINE.test(feature);

/** The bundle's features as shown next to its looks: the count line is left out ("drop") or says the looks' title ("swap"). */
export function featuresWithLooks(features: string[], looks: BundleLooks | null, mode: "drop" | "swap"): string[] {
  if (!looks?.title) return features;
  return mode === "drop" ? features.filter((f) => !isLooksCount(f)) : features.map((f) => (isLooksCount(f) ? looks.title! : f));
}

/**
 * Tiny Life at Home has no looks to list: its reminders say everything the bundle includes instead (owner, Dec 13),
 * with the photo count they booked (an extra baby adds photos).
 */
export function featuresAsLooks(features: string[], photos?: string | null): BundleLooks | null {
  if (!features.length) return null;
  return { title: null, items: features.map((f) => ({ name: null, text: withPhotoCount(f, photos) })) };
}

const PHOTOS_LINE = /\b(?:photos?|fotos?)\b/i;
/** A photo-count line ("25 candid photos") says the count they get. */
const withPhotoCount = (feature: string, photos?: string | null) => (photos && PHOTOS_LINE.test(feature) ? feature.replace(/^\d+(?:\s*[–-]\s*\d+)?/, photos) : feature);

/**
 * The bundle's details with its photo line saying the photo count from /admin → Pricing (owner, Dec 17: the Bundles page
 * said "12 edited digital photos" from the details while /book said 8 from the count). The count wins everywhere.
 */
export function featuresWithPhotos(features: string[], photos?: string | null): string[] {
  // only the first line that counts photos ("8 edited digital photos"), so a later line like "1 printed photo" stays
  const at = features.findIndex((f) => PHOTOS_LINE.test(f) && /^\s*\d/.test(f));
  return at < 0 ? features : features.map((f, i) => (i === at ? withPhotoCount(f, photos?.trim()) : f));
}

/** The line that says the bundle comes with a movie ("A 30–60 second tiny movie", "Una película corta…"). */
const MOVIE_LINE = /\b(?:movie|video|film)\b|pel[ií]cula|v[ií]deo/i;
export const hasMovie = (features: string[]) => features.some((f) => MOVIE_LINE.test(f));

/** The photo-count line from the bundle's details, with its count ("25 candid photos"), or null. */
export const photosLine = (features: string[], photos?: string | null) => {
  const line = features.find((f) => PHOTOS_LINE.test(f) && /^\s*\d/.test(f));
  return line ? withPhotoCount(line, photos) : null;
};

/**
 * Tiny Life at Home in the /book list (owner, Dec 17: on phones nothing said candid photos or the movie): its description,
 * then each detail from /admin → Pricing that its row doesn't already say (`shown`: the hours and who's in the photos),
 * the photo line with the bundle's photo count.
 */
export function lifestyleLooks(description: string | null | undefined, features: string[], shown: string[], photos?: string | null): BundleLooks | null {
  const said = new Set(shown.map((t) => t.trim().toLowerCase()).filter(Boolean));
  const own = looksOf(description);
  // the photo line says the bundle's photo count, like its row (owner, Dec 17: the row said 30, the box 25)
  const more = features.filter((f) => !said.has(f.trim().toLowerCase())).map((f) => ({ name: null, text: withPhotoCount(f, photos) }));
  const items = [...(own?.items ?? []), ...more];
  return items.length ? { title: null, items } : null;
}
