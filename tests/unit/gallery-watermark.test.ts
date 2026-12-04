import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** How a box of the photo changed: the mean and the largest brightening (0–255) between two same-size JPEGs. */
async function change(a: Buffer, b: Buffer, box: { left: number; top: number; width: number; height: number }) {
  const [x, y] = await Promise.all([a, b].map((img) => sharp(img).extract(box).raw().toBuffer()));
  let sum = 0;
  let up = 0;
  for (let i = 0; i < x.length; i++) {
    sum += Math.abs(x[i] - y[i]);
    up = Math.max(up, x[i] - y[i]);
  }
  return { mean: sum / x.length, up };
}
const boxes = async (img: Buffer) => {
  const { width = 0, height = 0 } = await sharp(img).metadata();
  const short = Math.min(width, height);
  const half = Math.round(short * 0.21);
  return {
    size: [width, height],
    middle: { left: Math.round(width / 2 - half), top: Math.round(height / 2 - short * 0.06), width: half * 2, height: Math.round(short * 0.12) },
    corner: { left: 0, top: 0, width: Math.round(short * 0.2), height: Math.round(short * 0.2) },
    // just outside the mark's width (42% of the short side), at the same height
    beside: { left: Math.round(width / 2 + short * 0.26), top: Math.round(height / 2 - short * 0.04), width: Math.round(short * 0.1), height: Math.round(short * 0.08) },
  };
};

describe("the gallery watermark (brief 09; owner, Dec 4: smaller, ~30%, white, never the season's logo)", () => {
  test("printed into the middle of the photo, soft (about 30% white); the corners and the sides stay as they were", async () => {
    const { plain, watermark } = await import("@/lib/gallery/watermark");
    const photo = readFileSync("public/portfolio/family-hands.jpg");
    const [marked, clean] = await Promise.all([watermark(photo, "en"), plain(photo)]);
    const b = await boxes(clean);
    expect((await boxes(marked)).size).toEqual(b.size);
    expect((await sharp(marked).metadata()).format).toBe("jpeg");
    const mid = await change(marked, clean, b.middle);
    expect(mid.mean).toBeGreaterThan(2);
    // white at ~30% can brighten a pixel by at most ~30% of the way to white (+ JPEG noise)
    expect(mid.up).toBeLessThan(95);
    expect((await change(marked, clean, b.corner)).mean).toBeLessThan(1);
    expect((await change(marked, clean, b.beside)).mean).toBeLessThan(1);
  }, 30_000);

  test("the words follow the language", async () => {
    const { watermark } = await import("@/lib/gallery/watermark");
    const photo = readFileSync("public/portfolio/cloud-wrap.jpg");
    const [en, es] = await Promise.all([watermark(photo, "en"), watermark(photo, "es")]);
    expect(en.equals(es)).toBe(false);
  }, 30_000);

  test("finished photos not paid yet: the mark without SNEAK PEEK, the same in both languages", async () => {
    const { plain, watermark } = await import("@/lib/gallery/watermark");
    const photo = readFileSync("public/portfolio/family-hands.jpg");
    const [peek, alone, clean] = await Promise.all([watermark(photo, "en"), watermark(photo, "en", false), plain(photo)]);
    expect(alone.equals(peek)).toBe(false);
    expect((await watermark(photo, "es", false)).equals(alone)).toBe(true);
    const b = await boxes(clean);
    expect((await change(alone, clean, b.middle)).mean).toBeGreaterThan(2);
    expect((await change(alone, clean, b.corner)).mean).toBeLessThan(1);
  }, 30_000);
});
