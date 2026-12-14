import en from "@/messages/en.json";
import es from "@/messages/es.json";
import type { AppLocale } from "@/i18n/config";
import { portfolio, portfolioCtas, type FeedBlock, type PortfolioPhoto } from "./portfolio";

/**
 * Editable image groups, named after WHERE they appear on the public site.
 * Every theme (Default, Thanksgiving, Christmas, New Year) shares this page
 * layout, so every theme has the same groups, each stored independently.
 */
export const MEDIA_GROUPS = {
  // the two pinned photos the old home page had at its top: kept in saved settings, no longer shown or edited (Nov 16)
  title: {
    slots: 2,
  },
  landing: {
    label: "Home Page and Ad Page",
    where: `The same photos show on the home page and the ad page (/home-sweet-home): the big photo at the top (a real in-home newborn photo; a family's photo only with their signed release; phones and computers show it in the same 3:2 shape as its preview here), one next to “${en.landing.why.title}” and one in “${en.landing.meet.title}”. Until you add one, the top photo is the first photo picked for the ad page in “Baby photos”, and the other two use the matching About Us photo (“Behind the scenes”, “Adrian & Alondra”).`,
    // saved choices keep their place (index); `order` is how /admin lists them (the big top photo first)
    slots: ["Why at home", "Who's coming", "Big top photo"],
    order: [2, 0, 1],
    /** Slots previewed in the 3:2 frame the site shows them in (the big top photo, owner Dec 3). */
    wide: [2],
  },
  about: {
    label: "About Us Page",
    where: "The four photos on the /about page. Until you add one, visitors see the matching “photo coming soon” card.",
    slots: ["Adrian & Alondra", "Behind the scenes", "Adrian at work", "Alondra styling a set"],
  },
  email: {
    label: "Emails",
    where: "The round photo in “Meet your photographers” in the booking confirmation email. It's shown as a small circle, so a close-up of your faces works best. Until you add one, the email uses the “Adrian & Alondra” photo from the About Us Page.",
    slots: ["Meet your photographers"],
  },
  sections: {
    label: "Portfolio Page: Baby photos",
    where: `The babies' photos on the Portfolio page (/portfolio), in this order: new pictures go first (newest to oldest) until you move them. Families tap one to see it whole and can use it as the inspiration for their session. The ones you put “on the ad page” also show on the home page and the ad page.`,
    maxSections: 10,
    maxPhotos: 12,
    /** Pictures that can be picked for the ad landing page's gallery. */
    landingPicks: 6,
  },
  candid: {
    label: "Portfolio Page: Candid photos",
    where: "The natural, unposed photos on the Portfolio page (/portfolio). With the first one you add, the page gets two buttons, “Baby photos” and “Candid photos”; until then visitors only see the baby photos. Families can use one as the inspiration for their session, like the baby photos. Only add families who said yes to the portfolio in their release.",
    maxPhotos: 60,
  },
  bigBox: {
    label: "Booking Page: Big box",
    where: `The photo in the “${en.bookingRequest.when.offer.title}” box on the booking page (/book), right under the bundle, where families add candid photos. One candid photo, shown upright, so keep the family in the middle. Until you add one, the box shows only its words. Only use a family who said yes to the portfolio in their release.`,
    slots: ["Candid photo"],
  },
};

/** One section of the home page's "Little moments": its pictures, then (optionally) the "Book a memory like this one" box. */
export interface MediaSection {
  /** Stable id (never shown). */
  id: string;
  photos: PortfolioPhoto[];
  /** Show the box after the pictures (needs its wording). */
  prompt: boolean;
  /** The picture shown in the box and picked when a parent books from it; null = the middle one. */
  promptPhotoId: string | null;
  /** The box's wording (kept while the box is switched off). */
  title: string;
  text: string;
  /** Matched wording for Spanish pages. */
  spanish: { title: string; text: string } | null;
}

/** One theme's pictures. */
export interface ThemeMedia {
  title: (PortfolioPhoto | null)[];
  landing: (PortfolioPhoto | null)[];
  about: (PortfolioPhoto | null)[];
  /** Photos used in emails (not on the website). */
  email: (PortfolioPhoto | null)[];
  /** "Little moments" sections; null = the Original theme's (built-in ones for the Original theme itself). */
  sections: MediaSection[] | null;
  /** Ids of the section pictures picked for the ad landing page (max 6); empty = the first 6. */
  landingPicks: string[];
  /** "Candid photos" on the portfolio page (owner, Dec 13); null = the Original theme's. */
  candid: PortfolioPhoto[] | null;
  /** The candid photos box on /book (owner, Dec 14). */
  bigBox: (PortfolioPhoto | null)[];
}

/** "Little moments" as saved before sections existed: three groups of 3 pictures, each with its box, then extra pictures. */
export interface LegacyMedia {
  groups: { photos: (PortfolioPhoto | null)[]; title?: string | null; text?: string | null; spanish?: { title: string; text: string } | null }[];
  extra: PortfolioPhoto[];
}

/**
 * An empty landing slot shows the About Us photo of the same subject (same frame shape): “Behind the scenes” (3:2) ←
 * “Behind the scenes”, “Adrian & Alondra” (4:5) ← “Adrian & Alondra”. The hero (slot 2) has no About Us match: the
 * page falls back to the first gallery photo.
 */
export const LANDING_FROM_ABOUT = [1, 0, null] as const;

/** The built-in pictures for every slot (same look as before slots existed). */
export const BUILT_IN = {
  title: [portfolio[0], portfolio[Math.min(4, portfolio.length - 1)]],
  /** The three "Little moments" sections before anything is changed in /admin. */
  sections: portfolioCtas.map((cta, gi): MediaSection => ({
    id: `section-${gi + 1}`,
    photos: portfolio.slice(gi * 3, gi * 3 + 3),
    prompt: true,
    promptPhotoId: null,
    title: cta.title,
    text: cta.text,
    spanish: es.home.portfolio.prompts[gi],
  })),
};

export function emptyThemeMedia(): ThemeMedia {
  return {
    title: [null, null],
    landing: MEDIA_GROUPS.landing.slots.map(() => null),
    about: MEDIA_GROUPS.about.slots.map(() => null),
    email: MEDIA_GROUPS.email.slots.map(() => null),
    sections: null,
    landingPicks: [],
    candid: null,
    bigBox: MEDIA_GROUPS.bigBox.slots.map(() => null),
  };
}

/**
 * Old "Little moments" settings -> sections with the same pictures, wording and order. An empty spot showed the
 * Original theme's picture (`base`), else the built-in one; extra pictures become a last section without a box.
 * null = nothing was changed, so the theme keeps following the Original theme (or the built-in sections).
 */
export function sectionsFromLegacy(own: LegacyMedia, base?: LegacyMedia): MediaSection[] | null {
  const changed = own.extra.length > 0 || own.groups.some((g) => g.photos.some(Boolean) || g.title || g.text || g.spanish);
  if (!changed) return null;
  const sections = BUILT_IN.sections.map((builtIn, gi): MediaSection => {
    const g = own.groups[gi];
    const b = base?.groups[gi];
    return {
      ...builtIn,
      photos: [0, 1, 2].map((i) => g?.photos[i] ?? b?.photos[i] ?? builtIn.photos[i]).filter(Boolean) as PortfolioPhoto[],
      title: g?.title?.trim() || b?.title?.trim() || builtIn.title,
      text: g?.text?.trim() || b?.text?.trim() || builtIn.text,
      spanish: g?.spanish ?? b?.spanish ?? builtIn.spanish,
    };
  });
  const extra = own.extra.length ? own.extra : (base?.extra ?? []);
  if (extra.length) sections.push({ id: "section-more", photos: extra, prompt: false, promptPhotoId: null, title: "", text: "", spanish: null });
  return sections;
}

/** Old single-list picture sets -> slots, keeping the same visual positions. */
export function mediaFromList(list: PortfolioPhoto[]): ThemeMedia {
  const m = emptyThemeMedia();
  if (!list.length) return m;
  m.title = [list[0] ?? null, list[Math.min(4, list.length - 1)] ?? null];
  m.sections = sectionsFromLegacy({ groups: [0, 1, 2].map((gi) => ({ photos: [0, 1, 2].map((i) => list[gi * 3 + i] ?? null) })), extra: list.slice(9) });
  return m;
}

/**
 * What the site shows for a theme: the theme's own picture for a slot, else the Default theme's picture for that slot
 * (`fallback`, for every other theme), else the built-in picture / "photo coming soon". "Little moments" sections go
 * as a whole: the theme's own sections, else the Default theme's, so a theme nobody customized looks like Default in
 * its own colors.
 */
export interface ResolvedSection {
  photos: PortfolioPhoto[];
  /** The "Book a memory like this one" box after the pictures; null = switched off. */
  prompt: { photo: PortfolioPhoto; title: string; text: string } | null;
}

export interface ResolvedMedia {
  title: PortfolioPhoto[];
  landing: (PortfolioPhoto | null)[];
  about: (PortfolioPhoto | null)[];
  sections: ResolvedSection[];
  /** The portfolio page's candid photos; none = the page shows only the baby photos, with no buttons. */
  candid: PortfolioPhoto[];
  /** The candid photos box on /book: its picture (no words shown, so the same in both languages), or none. */
  bigBox: PortfolioPhoto | null;
  /** The ad landing page's gallery: the pictures picked in /admin, else the first 6 (skipping the two title photos). */
  gallery: PortfolioPhoto[];
}

function localizedPhoto(photo: PortfolioPhoto | null | undefined, locale: AppLocale): PortfolioPhoto | null {
  if (!photo) return null;
  if (locale === "en") return photo;
  return photo.spanish ? { ...photo, ...photo.spanish } : null;
}

/** A theme's "Little moments" sections and landing picks: its own, else the Default theme's, else the built-in ones. */
export function sectionsFor(m: ThemeMedia | undefined, fallback?: ThemeMedia): { sections: MediaSection[]; landingPicks: string[] } {
  if (m?.sections) return { sections: m.sections, landingPicks: m.landingPicks };
  if (fallback?.sections) return { sections: fallback.sections, landingPicks: fallback.landingPicks };
  return { sections: BUILT_IN.sections, landingPicks: [] };
}

export function resolveMedia(m: ThemeMedia | undefined, fallback?: ThemeMedia, locale: AppLocale = "en"): ResolvedMedia {
  const media = m ?? emptyThemeMedia();
  const f = fallback;
  const about = MEDIA_GROUPS.about.slots.map((_, i) => media.about?.[i] ?? f?.about?.[i] ?? null);
  const title = MEDIA_GROUPS.title.slots ? [0, 1].map((i) => localizedPhoto(media.title[i] ?? f?.title[i] ?? BUILT_IN.title[i], locale)).filter(Boolean) as PortfolioPhoto[] : [];
  const { sections, landingPicks } = sectionsFor(media, f);
  const resolved = sections.map((s): ResolvedSection => {
    const photos = s.photos.map((photo) => localizedPhoto(photo, locale)).filter(Boolean) as PortfolioPhoto[];
    const wording = locale === "es" ? s.spanish : { title: s.title, text: s.text };
    const photo = photos.find((p) => p.id === s.promptPhotoId) ?? photos[Math.min(1, photos.length - 1)];
    return { photos, prompt: s.prompt && photo && wording?.title && wording.text ? { photo, title: wording.title, text: wording.text } : null };
  });
  const all = resolved.flatMap((s) => s.photos);
  const picked = all.filter((p) => landingPicks.includes(p.id));
  const titleIds = new Set(title.map((p) => p.id));
  return {
    title,
    landing: MEDIA_GROUPS.landing.slots.map((_, i) => {
      const fromAbout = LANDING_FROM_ABOUT[i];
      return localizedPhoto(media.landing?.[i] ?? f?.landing?.[i] ?? (fromAbout === null ? null : about[fromAbout]) ?? null, locale);
    }),
    about: about.map((photo) => localizedPhoto(photo, locale)),
    sections: resolved,
    candid: (media.candid ?? f?.candid ?? []).map((photo) => localizedPhoto(photo, locale)).filter(Boolean) as PortfolioPhoto[],
    bigBox: media.bigBox?.[0] ?? f?.bigBox?.[0] ?? null,
    gallery: (picked.length ? picked : all.filter((p) => !titleIds.has(p.id))).slice(0, MEDIA_GROUPS.sections.landingPicks),
  };
}

/** The Default theme's pictures, used for empty slots of every other theme. */
export const fallbackMediaFor = (themeId: string, all: Partial<Record<string, ThemeMedia>>): ThemeMedia | undefined => (themeId === "default" ? undefined : all.default);

/**
 * The "Meet your photographers" photo in the confirmation email for a theme: its own Emails photo, else the Original
 * theme's, else the "Adrian & Alondra" About Us photo (theme's own, then Original's). null = the email shows no photo.
 */
export function photographersEmailPhoto(all: Partial<Record<string, ThemeMedia>>, themeId: string): PortfolioPhoto | null {
  const own = all[themeId];
  const base = themeId === "default" ? undefined : all.default;
  return own?.email?.[0] ?? base?.email?.[0] ?? own?.about?.[0] ?? base?.about?.[0] ?? null;
}

/** Admin photo names that are file names ("IMG 6087", "UPDATED 10") never become alt text, nor a "(placeholder)" tag. */
export const altOf = (photo: PortfolioPhoto, fallback: string) => {
  const alt = photo.alt.replace(/\s*\((placeholder|foto provisional)\)\s*$/i, "").trim();
  return !alt || /^(img|dsc|updated|photo)[\s_-]*\d+$/i.test(alt) ? fallback : alt;
};

const standIns = new Set(portfolio.map((p) => p.src));
const real = (p: PortfolioPhoto | null): p is PortfolioPhoto => Boolean(p && !standIns.has(p.src));

/**
 * Only the owner's own photos, never the built-in stand-ins in /public/portfolio (blurred shapes from before the first
 * upload, which an owner's saved list can still hold): "every photo was taken in a family's own home" has to be true
 * (brief 05). An empty slot then shows its chalk placeholder, or nothing.
 */
export const withoutStandIns = (r: ResolvedMedia): ResolvedMedia => ({
  title: r.title.filter(real),
  landing: r.landing.map((p) => (real(p) ? p : null)),
  about: r.about.map((p) => (real(p) ? p : null)),
  sections: r.sections.map((s) => ({ photos: s.photos.filter(real), prompt: s.prompt && real(s.prompt.photo) ? s.prompt : null })),
  candid: r.candid.filter(real),
  bigBox: real(r.bigBox) ? r.bigBox : null,
  gallery: r.gallery.filter(real),
});

/** The owner's "Show the boxes" switch off (Photos / Media): the same pictures, no "Book a memory like this one" boxes. */
export const withoutBoxes = (r: ResolvedMedia): ResolvedMedia => ({ ...r, sections: r.sections.map((s) => ({ ...s, prompt: null })) });

/**
 * "Little moments" is one list (owner, Nov 11), saved as sections of up to `maxPhotos` pictures with no box, so an
 * older version of the site still reads it. Section ids are kept where they exist.
 */
export function chunkSections(photos: PortfolioPhoto[], previous: MediaSection[] = []): MediaSection[] {
  const { maxPhotos } = MEDIA_GROUPS.sections;
  const out: MediaSection[] = [];
  for (let i = 0; i < photos.length; i += maxPhotos) {
    out.push({ id: previous[out.length]?.id ?? `section-${out.length + 1}`, photos: photos.slice(i, i + maxPhotos), prompt: false, promptPhotoId: null, title: "", text: "", spanish: null });
  }
  return out;
}

/** The baby photos, in feed order. */
export const feedPhotos = (r: ResolvedMedia) => r.sections.flatMap((s) => s.photos);

/** Home page "Little moments" feed: each section's pictures in rows of 3, then its box (when switched on). */
export function buildFeedFromMedia(r: ResolvedMedia): FeedBlock[] {
  const feed: FeedBlock[] = [];
  for (const s of r.sections) {
    for (let i = 0; i < s.photos.length; i += 3) feed.push({ type: "photos", photos: s.photos.slice(i, i + 3) });
    if (s.prompt) feed.push({ type: "cta", ...s.prompt });
  }
  return feed;
}
