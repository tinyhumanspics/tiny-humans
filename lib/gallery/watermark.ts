import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { LOGO_LAYER_ORDER } from "@/config/logo/types";
import { getTheme } from "@/config/themes";
import type { AppLocale } from "@/i18n/config";

/**
 * The sneak peek watermark (brief 09): the live theme's logo (every layer, as on the site) with "SNEAK PEEK" /
 * "ADELANTO" under it, in the middle of the photo, ~58% of its short side, ~72% opacity, with a soft dark shadow.
 * Finished photos get the logo alone while the balance isn't paid (owner, Dec 4).
 * It's printed into the image file, so screenshots and "Save image" keep it.
 * Files: public/brand/<theme>/*.webp (the logo layers) and lib/gallery/assets/*.png (scripts/gallery-watermark-words.mjs).
 */
const ROOT = process.cwd();
const SIZE = 0.58;
const OPACITY = 0.72;
/** The word's height for a logo this wide (the preview: font size ≈ 13% of the logo's width). */
const WORD = 0.1;

const marks = new Map<string, Promise<Buffer>>();

async function buildMark(themeId: string, locale: AppLocale, words: boolean): Promise<Buffer> {
  const logo = getTheme(themeId).logo;
  const { width: W, height: H } = logo.drawing;
  const files = LOGO_LAYER_ORDER.map((name) => logo.layers[name]).filter((src): src is string => Boolean(src));
  const layers = await Promise.all(files.map(async (src) => sharp(await readFile(path.join(ROOT, "public", src))).resize(W, H).png().toBuffer()));
  // room around it so the shadow isn't cut off
  const pad = Math.round(W * 0.04);
  if (!words) {
    return sharp({ create: { width: W + pad * 2, height: H + pad * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(layers.map((input) => ({ input, left: pad, top: pad })))
      .png()
      .toBuffer();
  }
  const word = await readFile(path.join(ROOT, "lib/gallery/assets", locale === "es" ? "adelanto.png" : "sneak-peek.png"));
  const wordPng = await sharp(word).resize({ height: Math.round(W * WORD), width: Math.round(W * 0.9), fit: "inside" }).png().toBuffer();
  const wm = await sharp(wordPng).metadata();
  return sharp({ create: { width: W + pad * 2, height: H + (wm.height ?? 0) + pad * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([...layers.map((input) => ({ input, left: pad, top: pad })), { input: wordPng, left: pad + Math.round((W - (wm.width ?? 0)) / 2), top: pad + H }])
    .png()
    .toBuffer();
}

/** The mark for a theme and language, with or without the words (made once per server instance). */
function markFor(themeId: string, locale: AppLocale, words: boolean): Promise<Buffer> {
  const key = `${themeId}:${locale}:${words ? "words" : "logo"}`;
  let m = marks.get(key);
  if (!m) {
    m = buildMark(themeId, locale, words);
    m.catch(() => marks.delete(key));
    marks.set(key, m);
  }
  return m;
}

/**
 * The photo with the watermark printed in (JPEG). Turned the right way up first (phone photos carry a rotation tag).
 * `words`: "SNEAK PEEK" under the logo (sneak peek); without, the logo alone (finished photos not paid yet).
 */
export async function watermark(photo: Buffer, themeId: string, locale: AppLocale, words = true): Promise<Buffer> {
  const { data, info } = await sharp(photo, { failOn: "none" }).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const short = Math.min(info.width, info.height);
  const mark = await sharp(await markFor(themeId, locale, words)).resize({ width: Math.round(short * SIZE) }).png().toBuffer();
  const mm = await sharp(mark).metadata();
  const [mw, mh] = [mm.width ?? 0, mm.height ?? 0];
  const fg = await sharp(mark).linear([1, 1, 1, OPACITY], [0, 0, 0, 0]).png().toBuffer();
  const shadow = await sharp(mark)
    .linear([0, 0, 0, 0.5], [0, 0, 0, 0])
    .blur(Math.max(1, short * 0.006))
    .png()
    .toBuffer();
  const left = Math.round((info.width - mw) / 2);
  const top = Math.round((info.height - mh) / 2);
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .composite([
      { input: shadow, left, top: top + Math.round(short * 0.002) },
      { input: fg, left, top },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/** A photo as it is, turned the right way up, as JPEG (sneak peek with the watermark switched off). */
export async function plain(photo: Buffer): Promise<Buffer> {
  return sharp(photo, { failOn: "none" }).rotate().jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}
