import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { altOf, BUILT_IN, buildFeedFromMedia, chunkSections, emptyThemeMedia, fallbackMediaFor, feedPhotos, resolveMedia, withoutBoxes, type MediaSection } from "@/config/media";
import { portfolio, type PortfolioPhoto } from "@/config/portfolio";
import { allPhotoSources, defaultSettings, parseSettings, SettingsInputError, storedSettings } from "@/lib/settings/defaults";
import { autofillSettingsSpanish } from "@/lib/i18n/spanish-autofill";
import { spanishOwnerCopyIssues } from "@/i18n/publication-audit";
import type { SiteSettings } from "@/lib/settings/types";
import { liveMedia, SiteSettingsProvider } from "@/components/providers/SiteSettingsProvider";
import Portfolio from "@/features/home/Portfolio";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

const photo = (n: number, spanish = true): PortfolioPhoto => ({
  id: `photo-${n}`,
  src: `https://store.public.blob.vercel-storage.com/photos/${n}.jpg`,
  width: 900,
  height: 1125,
  title: `Photo ${n}`,
  alt: `Photo ${n}`,
  spanish: spanish ? { title: `Foto ${n}`, alt: `Foto ${n}` } : null,
});
const photos = (from: number, count: number) => Array.from({ length: count }, (_, i) => photo(from + i));
const section = (id: string, list: PortfolioPhoto[], extra: Partial<MediaSection> = {}): MediaSection => ({
  id, photos: list, prompt: true, promptPhotoId: null, title: `${id} title`, text: `${id} text`, spanish: { title: `${id} título`, text: `${id} texto` }, ...extra,
});
const settingsWith = (media: Record<string, unknown>) => parseSettings({ ...defaultSettings, media });
const feedShape = (feed: ReturnType<typeof buildFeedFromMedia>) =>
  feed.map((b) => (b.type === "photos" ? b.photos.map((p) => p.id) : `box:${b.photo.id}:${b.title}|${b.text}`));

/** "Little moments" exactly as production saved it before sections existed (three groups, custom wording on two). */
const legacyDefault = {
  title: [photo(90), photo(91)],
  groups: [
    { photos: photos(1, 3), title: null, text: null, spanish: { title: "¿Te encanta?", text: "Planifiquemos." } },
    { photos: photos(4, 3), title: "Want to save this memory?", text: "Baby, parents and all the tiny details", spanish: { title: "Imagina", text: "Tu bebé" } },
    { photos: photos(7, 3), title: null, text: "Let's catch it before it's too late", spanish: { title: "¿Quieres?", text: "Cada etapa." } },
  ],
  extra: [],
};

describe("settings saved before sections existed", () => {
  test("become sections with the same pictures, wording and order", () => {
    const s = settingsWith({ default: legacyDefault });
    const feed = buildFeedFromMedia(resolveMedia(s.media.default));
    expect(feedShape(feed)).toEqual([
      ["photo-1", "photo-2", "photo-3"], `box:photo-2:${en.home.portfolio.prompts[0].title}|${en.home.portfolio.prompts[0].text}`,
      ["photo-4", "photo-5", "photo-6"], "box:photo-5:Want to save this memory?|Baby, parents and all the tiny details",
      ["photo-7", "photo-8", "photo-9"], `box:photo-8:${en.home.portfolio.prompts[2].title}|Let's catch it before it's too late`,
    ]);
    // the Spanish page now shows the Spanish wording saved in /admin
    expect(feedShape(buildFeedFromMedia(resolveMedia(s.media.default, undefined, "es"))).filter((b) => typeof b === "string")).toEqual([
      "box:photo-2:¿Te encanta?|Planifiquemos.", "box:photo-5:Imagina|Tu bebé", "box:photo-8:¿Quieres?|Cada etapa.",
    ]);
  });

  test("extra pictures become a last section without a box, still in rows of 3", () => {
    const s = settingsWith({ default: { ...legacyDefault, extra: photos(20, 4) } });
    const feed = feedShape(buildFeedFromMedia(resolveMedia(s.media.default)));
    expect(feed.slice(-2)).toEqual([["photo-20", "photo-21", "photo-22"], ["photo-23"]]);
    expect(s.media.default?.sections?.at(-1)).toMatchObject({ prompt: false, photos: photos(20, 4) });
  });

  test("an untouched theme keeps following the Original theme", () => {
    const s = settingsWith({ default: legacyDefault, christmas: { title: [photo(95)] } });
    expect(s.media.christmas?.sections).toBeNull();
    const christmas = resolveMedia(s.media.christmas, fallbackMediaFor("christmas", s.media));
    expect(christmas.sections.map((x) => x.photos.map((p) => p.id))).toEqual([["photo-1", "photo-2", "photo-3"], ["photo-4", "photo-5", "photo-6"], ["photo-7", "photo-8", "photo-9"]]);
  });

  test("a partly changed theme fills its empty spots from the Original theme, as before", () => {
    const s = settingsWith({
      default: legacyDefault,
      christmas: { groups: [{ photos: [null, photo(30), null], title: "Merry", text: null }] },
    });
    const own = s.media.christmas?.sections;
    expect(own?.map((x) => x.photos.map((p) => p.id))).toEqual([["photo-1", "photo-30", "photo-3"], ["photo-4", "photo-5", "photo-6"], ["photo-7", "photo-8", "photo-9"]]);
    expect(own?.[0]).toMatchObject({ title: "Merry", text: en.home.portfolio.prompts[0].text });
    expect(own?.[1].title).toBe("Want to save this memory?");
  });

  test("nothing changed at all = the built-in sections", () => {
    const r = resolveMedia(settingsWith({ default: { title: [photo(90)] } }).media.default);
    expect(r.sections.map((x) => x.prompt?.title)).toEqual(en.home.portfolio.prompts.map((p) => p.title));
    expect(r.sections.flatMap((x) => x.photos)).toEqual(portfolio.slice(0, 9));
    expect(resolveMedia(undefined, undefined, "es").sections.map((x) => x.prompt?.title)).toEqual(es.home.portfolio.prompts.map((p) => p.title));
  });
});

describe("sections", () => {
  const media = (sections: MediaSection[], landingPicks: string[] = []) => ({ ...emptyThemeMedia(), title: [photo(90), photo(91)], sections, landingPicks });

  test("the box can be switched off and can show any picture of its section", () => {
    const r = resolveMedia(media([
      section("a", photos(1, 5), { promptPhotoId: "photo-4" }),
      section("b", photos(6, 2), { prompt: false }),
      section("c", photos(8, 1)),
      section("empty", []),
    ]));
    expect(feedShape(buildFeedFromMedia(r))).toEqual([
      ["photo-1", "photo-2", "photo-3"], ["photo-4", "photo-5"], "box:photo-4:a title|a text",
      ["photo-6", "photo-7"],
      ["photo-8"], "box:photo-8:c title|c text",
    ]);
  });

  test("a new section's box picture is the one a parent books with (the booking pages can find it, in both languages)", () => {
    const list = [section("a", photos(1, 3)), section("new", photos(4, 4), { promptPhotoId: "photo-6" })];
    for (const locale of ["en", "es"] as const) {
      const r = resolveMedia(media(list), undefined, locale);
      const box = buildFeedFromMedia(r).filter((b) => b.type === "cta").at(-1);
      expect(box?.type === "cta" && box.photo.id).toBe("photo-6");
      // the booking pages look the picked picture up among these (findPhoto)
      expect(feedPhotos(r).find((p) => p.id === "photo-6")?.title).toBe(locale === "en" ? "Photo 6" : "Foto 6");
    }
  });

  test("the landing page shows the picked pictures (feed order), else the first 6 that aren't title photos", () => {
    const list = [section("a", [photo(90), ...photos(1, 4)]), section("b", photos(5, 6))];
    expect(resolveMedia(media(list)).gallery.map((p) => p.id)).toEqual(["photo-1", "photo-2", "photo-3", "photo-4", "photo-5", "photo-6"]);
    expect(resolveMedia(media(list, ["photo-9", "photo-2"])).gallery.map((p) => p.id)).toEqual(["photo-2", "photo-9"]);
  });

  test("Spanish pages leave out pictures and boxes without Spanish copy", () => {
    const r = resolveMedia(media([section("a", [photo(1), photo(2, false)], { spanish: null }), section("b", photos(3, 3))]), undefined, "es");
    expect(r.sections[0]).toEqual({ photos: [{ ...photo(1), ...photo(1).spanish }], prompt: null });
    expect(r.sections[1].prompt).toMatchObject({ title: "b título", text: "b texto" });
  });

  test("the site-wide boxes switch (owner, Nov 11): off hides every box but keeps the pictures and each section's wording", () => {
    // older saves have no switch: the boxes stay on
    expect(parseSettings({ themeId: "default", media: {} }).portfolioBoxes).toBe(true);
    expect(parseSettings({ themeId: "default", media: {}, portfolioBoxes: false }).portfolioBoxes).toBe(false);
    expect((storedSettings({ ...defaultSettings, portfolioBoxes: false }) as { portfolioBoxes: boolean }).portfolioBoxes).toBe(false);
    const list = [section("a", photos(1, 3)), section("b", photos(4, 3))];
    const r = resolveMedia(media(list));
    expect(buildFeedFromMedia(r).filter((b) => b.type === "cta")).toHaveLength(2);
    const off = withoutBoxes(r);
    expect(buildFeedFromMedia(off).filter((b) => b.type === "cta")).toHaveLength(0);
    expect(feedPhotos(off)).toEqual(feedPhotos(r));
    // the boxes are gone (owner, Nov 11): their Spanish wording is never needed to publish Spanish
    const issues = (s: Partial<SiteSettings>) => spanishOwnerCopyIssues({ ...defaultSettings, media: { default: media([section("a", photos(1, 3), { spanish: null })]) }, ...s } as SiteSettings);
    expect(issues({})).toEqual([]);
    expect(issues({ portfolioBoxes: false })).toEqual([]);
  });

  test("box wording never holds the Spanish site back (the boxes are gone since Nov 11)", () => {
    const issues = (list: MediaSection[]) => spanishOwnerCopyIssues({ ...defaultSettings, media: { default: media(list) } } as SiteSettings);
    expect(issues([section("a", photos(1, 3), { spanish: null })])).toEqual([]);
    expect(issues([section("a", photos(1, 3), { spanish: null, prompt: false })])).toEqual([]);
  });

  test("parsing keeps limits, unique picture ids and only known landing picks; a box needs its wording", () => {
    const parse = (sections: unknown[], landingPicks: unknown[] = []) => settingsWith({ default: { sections, landingPicks } }).media.default!;
    const m = parse([section("a", [photo(1), photo(1)]), section("a", photos(2, 2), { title: "", prompt: true })], ["photo-2", "nope", "photo-2"]);
    expect(m.sections?.map((x) => x.id)).toEqual(["a", "a-2"]);
    expect(m.sections?.[0].photos.map((p) => p.id)).toEqual(["photo-1", "photo-1-1-2"]);
    expect(m.sections?.[1].prompt).toBe(false);
    expect(m.landingPicks).toEqual(["photo-2"]);
    expect(() => parse(Array.from({ length: 11 }, (_, i) => section(`s${i}`, [])))).toThrow(SettingsInputError);
    expect(() => parse([section("a", photos(1, 13))])).toThrow(SettingsInputError);
    const eight = [section("x", photos(1, 4)), section("y", photos(5, 4))];
    expect(parse(eight, photos(1, 8).map((p) => p.id)).landingPicks).toEqual(photos(1, 6).map((p) => p.id));
  });

  test("the stored file round-trips and also carries the older fields for a revert", () => {
    const s = settingsWith({ default: { sections: [section("a", photos(1, 5)), section("b", photos(6, 1), { prompt: false }), section("c", photos(7, 3)), section("d", photos(10, 2))], landingPicks: ["photo-3"] } });
    const stored = JSON.parse(JSON.stringify(storedSettings(s)));
    expect(parseSettings(stored)).toEqual(s);
    const older = stored.media.default;
    expect(older.groups.map((g: { photos: (PortfolioPhoto | null)[] }) => g.photos.map((p) => p?.id ?? null))).toEqual([["photo-1", "photo-2", "photo-3"], ["photo-6", null, null], ["photo-7", "photo-8", "photo-9"]]);
    expect(older.extra.map((p: PortfolioPhoto) => p.id)).toEqual(["photo-4", "photo-5", "photo-10", "photo-11"]);
    // a theme that follows the Original theme stays that way
    const following = parseSettings(JSON.parse(JSON.stringify(storedSettings(settingsWith({ default: { sections: [] }, christmas: { sections: null } })))));
    expect(following.media.christmas?.sections).toBeNull();
  });
});

describe("one Little moments list (owner, Nov 11)", () => {
  const photo = (n: number) => ({ ...BUILT_IN.sections[0].photos[0], id: `p${n}` });
  test("saved as sections of up to 12 with no box, keeping the old section ids; the feed reads it back in order", () => {
    const list = Array.from({ length: 27 }, (_, i) => photo(i + 1));
    const previous = BUILT_IN.sections;
    const sections = chunkSections(list, previous);
    expect(sections.map((s) => s.photos.length)).toEqual([12, 12, 3]);
    expect(sections.map((s) => s.id)).toEqual(previous.map((s) => s.id));
    expect(sections.every((s) => s.prompt === false && s.promptPhotoId === null && s.spanish === null)).toBe(true);
    expect(feedPhotos(resolveMedia({ ...emptyThemeMedia(), sections })).map((p) => p.id)).toEqual(list.map((p) => p.id));
    expect(chunkSections([], previous)).toEqual([]);
  });
});

describe("public pages (brief 05)", () => {
  const standIn = portfolio.find((p) => p.id === "tummy-time")!;

  test("once the owner has saved photos, the built-in stand-ins never show, in any slot", () => {
    const media = { ...emptyThemeMedia(), about: [standIn, photo(1)], sections: chunkSections([photo(2), standIn, photo(3)]) };
    const live = liveMedia(settingsWith({ default: media }));
    expect(feedPhotos(live).map((p) => p.id)).toEqual(["photo-2", "photo-3"]);
    expect(live.about.slice(0, 2).map((p) => p?.id ?? null)).toEqual([null, "photo-1"]);
    // no title photos saved: the built-in ones are stand-ins too
    expect(live.title).toEqual([]);
    expect(live.gallery.map((p) => p.id)).toEqual(["photo-2", "photo-3"]);
  });

  test("a site with no photos saved yet (local, tests) still shows the built-in ones", () => {
    expect(feedPhotos(liveMedia(settingsWith({}))).length).toBeGreaterThan(0);
  });

  test("file-name alts and the placeholder tag never reach a page", () => {
    expect(altOf({ ...photo(1), alt: "IMG 6087" }, "Adrian & Alondra")).toBe("Adrian & Alondra");
    expect(altOf({ ...photo(1), alt: "UPDATED 10" }, "fallback")).toBe("fallback");
    expect(altOf(standIn, "fallback")).toBe("Baby during tummy time on a cream blanket");
    expect(altOf({ ...photo(1), alt: "Newborn David" }, "fallback")).toBe("Newborn David");
  });
});

describe("candid photos on the portfolio page (owner, Dec 13)", () => {
  const theme = (baby: PortfolioPhoto[], candid: PortfolioPhoto[] | null) => ({ ...emptyThemeMedia(), sections: chunkSections(baby), candid });
  const ids = (list: PortfolioPhoto[]) => list.map((p) => p.id);
  const page = (s: SiteSettings, locale: "en" | "es" = "en") =>
    renderToStaticMarkup(createElement(SiteSettingsProvider, { initial: s, locale } as ComponentProps<typeof SiteSettingsProvider>, createElement(Portfolio, { messages: (locale === "es" ? es : en).home.portfolio as typeof en.home.portfolio, locale })));

  test("each theme keeps its own: its photos, else the Original theme's; they never reach the home or ad page", () => {
    const s = settingsWith({ default: theme(photos(1, 2), photos(20, 2)), christmas: theme(photos(3, 2), photos(30, 3)), newYear: theme(photos(5, 1), null), thanksgiving: theme(photos(7, 1), []) });
    const live = (themeId: SiteSettings["themeId"]) => liveMedia({ ...s, themeId });
    expect(ids(live("christmas").candid)).toEqual(["photo-30", "photo-31", "photo-32"]);
    expect(ids(live("newYear").candid)).toEqual(["photo-20", "photo-21"]);
    expect(ids(live("thanksgiving").candid)).toEqual([]);
    expect(ids(live("christmas").gallery)).toEqual(["photo-3", "photo-4"]);
    expect(ids(feedPhotos(live("christmas")))).toEqual(["photo-3", "photo-4"]);
  });

  test("saved and read back whole; settings from before have none", () => {
    const s = settingsWith({ default: theme(photos(1, 2), photos(20, 3)) });
    expect(parseSettings(JSON.parse(JSON.stringify(storedSettings(s))))).toEqual(s);
    expect(settingsWith({ default: legacyDefault }).media.default?.candid).toBeNull();
    // the same id in both parts would mix up a family's inspiration
    expect(ids(settingsWith({ default: theme(photos(1, 1), photos(1, 2)) }).media.default!.candid!)).toEqual(["photo-1-candid-1", "photo-2"]);
    expect(() => settingsWith({ default: theme([], photos(1, 61)) })).toThrow(SettingsInputError);
  });

  test("a candid photo another theme still shows keeps its file", () => {
    const s = settingsWith({ christmas: theme([], photos(30, 1)), newYear: theme([], photos(30, 1)) });
    expect(allPhotoSources({ ...s, media: { newYear: s.media.newYear } })).toEqual([photo(30).src]);
  });

  test("their Spanish is filled in when they're saved; the Spanish page leaves out one without it", async () => {
    const s = settingsWith({ default: theme(photos(1, 1), [photo(20, false)]) });
    expect(liveMedia(s, "es").candid).toEqual([]);
    const { settings } = await autofillSettingsSpanish(s, async (texts) => texts.map((t) => `ES:${t}`));
    expect(liveMedia(settings, "es").candid.map((p) => p.title)).toEqual(["ES:Photo 20"]);
  });

  test("the page: no buttons until there's a candid photo, then Baby photos (open first) and Candid photos, in both languages", () => {
    const without = page(settingsWith({ default: theme(photos(1, 2), null) }));
    expect(without).not.toContain("Candid photos");
    expect(without.match(/Open photo/g)).toHaveLength(2);
    const both = settingsWith({ default: theme(photos(1, 2), photos(20, 3)) });
    expect(page(both)).toMatch(/aria-pressed="true">Baby photos<\/button><button[^>]*aria-pressed="false">Candid photos</);
    expect(page(both).match(/Open photo/g)).toHaveLength(2);
    expect(page(both, "es")).toMatch(/aria-pressed="true">Fotos de bebés<\/button><button[^>]*aria-pressed="false">Fotos espontáneas</);
    // only candid photos: they show, still with no buttons
    const only = page(settingsWith({ default: theme([], photos(20, 3)) }));
    expect(only).not.toContain("aria-pressed");
    expect(only.match(/Open photo/g)).toHaveLength(3);
  });
});

describe("the candid photos box on /book (owner, Dec 14)", () => {
  const box = (p: PortfolioPhoto | null) => ({ ...emptyThemeMedia(), bigBox: [p] });

  test("none until the owner adds one; then the theme's, else the Original theme's, in both languages", () => {
    expect(liveMedia(defaultSettings).bigBox).toBeNull();
    const s = settingsWith({ default: box(photo(40, false)), christmas: box(photo(41)), newYear: box(null) });
    const src = (themeId: SiteSettings["themeId"], locale: "en" | "es" = "en") => liveMedia({ ...s, themeId }, locale).bigBox?.src;
    expect(src("christmas")).toBe(photo(41).src);
    expect(src("newYear")).toBe(photo(40).src);
    expect(src("newYear", "es")).toBe(photo(40).src);
  });

  test("saved and read back; its file is kept; settings from before have none", () => {
    const s = settingsWith({ default: box(photo(40)) });
    expect(parseSettings(JSON.parse(JSON.stringify(storedSettings(s))))).toEqual(s);
    expect(allPhotoSources(s)).toEqual([photo(40).src]);
    expect(settingsWith({ default: legacyDefault }).media.default?.bigBox).toEqual([null]);
  });
});
