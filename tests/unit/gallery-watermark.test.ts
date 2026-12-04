import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

const pixel = async (img: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
};
const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) > 25;

describe("the sneak peek watermark (brief 09)", () => {
  test("printed into the middle of the photo; the corners stay as they were; same size", async () => {
    const { plain, watermark } = await import("@/lib/gallery/watermark");
    const photo = readFileSync("public/portfolio/basket-nap.jpg");
    const marked = await watermark(photo, "default", "en");
    const clean = await plain(photo);
    const m = await sharp(marked).metadata();
    const c = await sharp(clean).metadata();
    expect([m.width, m.height]).toEqual([c.width, c.height]);
    expect(m.format).toBe("jpeg");
    // the sun sits above the middle: a yellow-ish change there, nothing in the corner
    const short = Math.min(m.width!, m.height!);
    const sunX = Math.round(m.width! / 2 - short * 0.1);
    const sunY = Math.round(m.height! / 2 - short * 0.12);
    expect(far(await pixel(marked, sunX, sunY), await pixel(clean, sunX, sunY))).toBe(true);
    expect(far(await pixel(marked, 5, 5), await pixel(clean, 5, 5))).toBe(false);
  }, 30_000);

  test("the word follows the language and the logo follows the season", async () => {
    const { watermark } = await import("@/lib/gallery/watermark");
    const photo = readFileSync("public/portfolio/cloud-wrap.jpg");
    const [en, es, xmas] = await Promise.all([watermark(photo, "default", "en"), watermark(photo, "default", "es"), watermark(photo, "christmas", "en")]);
    expect(en.equals(es)).toBe(false);
    expect(en.equals(xmas)).toBe(false);
  }, 30_000);

  test("finished photos not paid yet: the logo alone (no SNEAK PEEK), still in the middle", async () => {
    const { plain, watermark } = await import("@/lib/gallery/watermark");
    const photo = readFileSync("public/portfolio/basket-nap.jpg");
    const [peek, logo, clean] = await Promise.all([watermark(photo, "default", "en"), watermark(photo, "default", "en", false), plain(photo)]);
    expect(logo.equals(peek)).toBe(false);
    // the language only changes the words, so the logo-only mark is the same in Spanish
    expect((await watermark(photo, "default", "es", false)).equals(logo)).toBe(true);
    const m = await sharp(logo).metadata();
    const short = Math.min(m.width!, m.height!);
    const sunX = Math.round(m.width! / 2 - short * 0.1);
    const sunY = Math.round(m.height! / 2 - short * 0.12);
    expect(far(await pixel(logo, sunX, sunY), await pixel(clean, sunX, sunY))).toBe(true);
    expect(far(await pixel(logo, 5, 5), await pixel(clean, 5, 5))).toBe(false);
  }, 30_000);
});
