import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { AppLocale } from "@/i18n/config";

/**
 * The gallery watermark (brief 09; owner, Dec 4: smaller, about 30% opacity, never the season's logo): the sun and
 * cloud in white chalk with "Tiny Humans" beside it, and "SNEAK PEEK" / "ADELANTO" under it on the sneak peek. It sits
 * in the middle of the photo (the whole mark ~42% of the photo's short side), with a faint shadow so it still shows on
 * a white blanket. Finished photos get it without the words while the balance isn't paid. It's printed into the image
 * file, so screenshots and "Save image" keep it. Files: public/brand/default/*.webp (the logo's layers, turned white
 * here) and lib/gallery/assets/*.png (the words: scripts/gallery-watermark-words.mjs).
 */
const ROOT = process.cwd();
const SIZE = 0.42;
const OPACITY = 0.3;
const SHADOW = 0.16;

const marks = new Map<string, Promise<Buffer>>();
const clear = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
/** White with this alpha (a layer's own shape and chalk grain). */
const whiteWith = (alpha: Buffer, width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#ffffff" } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();

/** A picture's shape in white chalk, trimmed to what's drawn. */
async function whiteLayer(file: string): Promise<{ png: Buffer; alpha: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(await readFile(path.join(ROOT, file))).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  return { png: await whiteWith(data, info.width, info.height), alpha: data, width: info.width, height: info.height };
}
const trimmed = async (png: Buffer) => sharp(png).trim({ threshold: 1 }).png().toBuffer();
const sizeOf = async (png: Buffer) => {
  const m = await sharp(png).metadata();
  return { width: m.width ?? 0, height: m.height ?? 0 };
};

async function buildMark(locale: AppLocale, words: boolean): Promise<Buffer> {
  const [sun, rays, cloud, text] = await Promise.all(["sun", "rays", "cloud", "text"].map((n) => whiteLayer(`public/brand/default/${n}.webp`)));
  const { width: W, height: H } = cloud;
  // a thin gap around the cloud, so it still reads in front of the sun (all white otherwise)
  const around = await sharp(cloud.alpha, { raw: { width: W, height: H, channels: 1 } }).blur(7).threshold(8).raw().toBuffer();
  const back = await clear(W, H)
    .composite([{ input: rays.png }, { input: sun.png }, { input: await whiteWith(around, W, H), blend: "dest-out" }])
    .png()
    .toBuffer();
  const icon = await trimmed(await clear(W, H).composite([{ input: back }, { input: cloud.png }]).png().toBuffer());
  const is = await sizeOf(icon);
  // "Tiny Humans" beside the sun and cloud, about 60% of their height
  const name = await sharp(await trimmed(text.png)).resize({ height: Math.round(is.height * 0.62) }).png().toBuffer();
  const ns = await sizeOf(name);
  const gap = Math.round(is.height * 0.14);
  const width = is.width + gap + ns.width;
  const layers = [
    { input: icon, left: 0, top: 0 },
    { input: name, left: is.width + gap, top: Math.round((is.height - ns.height) / 2) },
  ];
  let height = is.height;
  if (words) {
    const peek = await whiteLayer(`lib/gallery/assets/${locale === "es" ? "adelanto.png" : "sneak-peek.png"}`);
    const word = await sharp(await trimmed(peek.png)).resize({ height: Math.round(is.height * 0.34) }).png().toBuffer();
    const ws = await sizeOf(word);
    const top = is.height + Math.round(is.height * 0.16);
    layers.push({ input: word, left: Math.round((width - ws.width) / 2), top });
    height = top + ws.height;
  }
  // room around it so the shadow isn't cut off
  const pad = Math.round(is.height * 0.08);
  return clear(width + pad * 2, height + pad * 2)
    .composite(layers.map((l) => ({ ...l, left: l.left + pad, top: l.top + pad })))
    .png()
    .toBuffer();
}

/** The mark with or without the words, in a language (made once per server instance). */
function markFor(locale: AppLocale, words: boolean): Promise<Buffer> {
  const key = words ? `words:${locale}` : "plain";
  let m = marks.get(key);
  if (!m) {
    m = buildMark(locale, words);
    m.catch(() => marks.delete(key));
    marks.set(key, m);
  }
  return m;
}

/**
 * The photo with the watermark printed in (JPEG). Turned the right way up first (phone photos carry a rotation tag).
 * `words`: "SNEAK PEEK" under it (sneak peek); without, the mark alone (finished photos not paid yet).
 */
export async function watermark(photo: Buffer, locale: AppLocale, words = true): Promise<Buffer> {
  const { data, info } = await sharp(photo, { failOn: "none" }).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const short = Math.min(info.width, info.height);
  const mark = await sharp(await markFor(locale, words)).resize({ width: Math.round(short * SIZE) }).png().toBuffer();
  const { width: mw, height: mh } = await sizeOf(mark);
  const fg = await sharp(mark).linear([1, 1, 1, OPACITY], [0, 0, 0, 0]).png().toBuffer();
  const shadow = await sharp(mark)
    .linear([0, 0, 0, SHADOW], [0, 0, 0, 0])
    .blur(Math.max(1, short * 0.004))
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
