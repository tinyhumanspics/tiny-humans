// The words printed under the logo on sneak peek photos (brief 09): "SNEAK PEEK" (English) and "ADELANTO" (Spanish),
// white, in the site's chalk font (app/fonts/schoolbell-400.woff2), on a transparent background, trimmed. The
// watermark (lib/gallery/watermark.ts) colours nothing: it scales these and the live theme's logo layers.
// Usage from the repo root: node scripts/gallery-watermark-words.mjs   (writes lib/gallery/assets/*.png)
import fs from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const font = fs.readFileSync("app/fonts/schoolbell-400.woff2").toString("base64");
const words = { "sneak-peek": "SNEAK PEEK", adelanto: "ADELANTO" };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2400, height: 400 } });
for (const [file, text] of Object.entries(words)) {
  await page.setContent(`<style>@font-face{font-family:S;src:url(data:font/woff2;base64,${font})}html,body{margin:0;background:transparent}
    p{margin:0;padding:40px;font:400 200px/1 S;letter-spacing:.04em;color:#f4f2ea;white-space:nowrap;display:inline-block}</style><p>${text}</p>`);
  await page.evaluate(() => document.fonts.ready);
  const shot = await page.locator("p").screenshot({ omitBackground: true });
  await sharp(shot).trim({ threshold: 1 }).png({ compressionLevel: 9 }).toFile(`lib/gallery/assets/${file}.png`);
  console.log(file, (await sharp(`lib/gallery/assets/${file}.png`).metadata()).width);
}
await browser.close();
