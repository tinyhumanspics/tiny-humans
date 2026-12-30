import { expect, test } from "@playwright/test";

/** Owner, Nov 16: the home page is the ad page with "Tiny moments. Big memories."; the portfolio is its own page; the menu has Home. */
test("home: the ad page's layout with its own title and one Check dates", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText(/Tiny moments\.\s*Big memories\./);
  // no small line above the title on any public page (brief 05b)
  await expect(page.getByText("Miami to Orlando", { exact: true })).toHaveCount(0);
  const check = page.locator("main a", { hasText: "Check dates" }).first();
  await expect(check).toHaveAttribute("href", /^\/book\?bundle=/);
  // the same sections as the ad page
  await expect(page.getByRole("heading", { name: "The first weeks are for staying home." })).toBeVisible();
  await expect(page.locator("#bundles")).toHaveCount(1);
});

test("the menu: Home, Portfolio (its own page), Bundles, Book", async ({ page }) => {
  await page.goto("/bundles");
  const nav = page.locator("header nav");
  await expect(nav.locator("a", { hasText: /^Home$/ })).toHaveAttribute("href", "/");
  await expect(nav.locator("a", { hasText: /^Portfolio$/ })).toHaveAttribute("href", "/portfolio");
  await expect(nav.locator("a", { hasText: /^Book$/ })).toHaveAttribute("href", "/book");
});

test("portfolio: only the babies' photos, each opens the viewer, then Check dates", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(page.getByRole("heading", { level: 1, name: /Little moments/ })).toBeVisible();
  const photos = page.getByRole("button", { name: /Open photo \d+ of/ });
  await expect(photos.first()).toBeVisible();
  await photos.first().click();
  await expect(page.getByRole("dialog", { name: "Photo viewer" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("main a", { hasText: "Check dates" })).toHaveAttribute("href", "/book");
});

/** Owner, Dec 30: on iPhones the right column was empty. Safari doesn't paint a fading photo past the first CSS column. */
test("portfolio: every photo on the screen is really painted, in every column, also while it fades and lifts", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/portfolio");
  const items = page.locator("#portfolio li");
  const lefts = await items.evaluateAll((lis) => lis.map((li) => Math.round(li.getBoundingClientRect().left)));
  const tops = lefts.flatMap((left, i) => (lefts.indexOf(left) === i ? [i] : []));
  expect(tops.length).toBeGreaterThan(1);
  for (const i of tops) {
    const item = items.nth(i);
    await item.evaluate((li) => window.scrollTo(0, li.getBoundingClientRect().top + window.scrollY - 320));
    await expect(item).toHaveAttribute("data-reveal", /shown|done/);
    await expect(item).toHaveCSS("opacity", "1");
    await page.waitForTimeout(1200); // the page-open drawing
    const photo = item.locator("img");
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    // the same spot with and without the photo: two equal pictures mean the browser never painted it
    const box = (await photo.boundingBox())!;
    const clip = { x: box.x + box.width / 4, y: box.y + box.height / 4, width: box.width / 2, height: box.height / 2 };
    const see = () => page.screenshot({ clip });
    await item.evaluate((li) => (li.style.visibility = "hidden"));
    const empty = await see();
    await item.evaluate((li) => (li.style.visibility = ""));
    expect((await see()).equals(empty), `photo ${i + 1}, resting`).toBe(false);
    // halfway through the lift (hover, or a tap on a phone) and halfway through the fade
    await item.getByRole("button").hover();
    await page.waitForTimeout(120);
    expect((await see()).equals(empty), `photo ${i + 1}, lifting`).toBe(false);
    await item.evaluate((li) => { li.dataset.revealMode = "fade"; li.dataset.reveal = "hidden"; });
    await expect(item).toHaveCSS("opacity", "0");
    await item.evaluate((li) => { li.style.transitionDuration = "20s"; li.dataset.reveal = "shown"; });
    await expect.poll(async () => Number(await item.evaluate((li) => getComputedStyle(li).opacity))).toBeGreaterThan(0.2);
    expect((await see()).equals(empty), `photo ${i + 1}, fading in`).toBe(false);
  }
});

test("home and ad page show the same \"Real homes. Real families.\" photos (the ones ticked for the ad page)", async ({ page }) => {
  const photos = async (path: string) => {
    await page.goto(path);
    return page.locator('section[aria-labelledby="landing-work"] img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute("src")));
  };
  const home = await photos("/");
  expect(home.length).toBeGreaterThan(0);
  expect(home).toEqual(await photos("/home-sweet-home"));
});

test("the ad page: no menu, a plain logo, the language switch only; no line above the title (brief 05b)", async ({ page }) => {
  await page.goto("/home-sweet-home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("header nav")).toHaveCount(0);
  await expect(page.locator("header a", { hasText: /^(Home|Portfolio|Bundles|Book)$/ })).toHaveCount(0);
  await expect(page.locator("header").getByRole("link", { name: /Tiny Humans/ })).toHaveCount(0);
  await expect(page.getByText("The Stay-Home Session · Miami", { exact: true })).toHaveCount(0);
  // every other page keeps the menu
  await page.goto("/bundles");
  await expect(page.locator("header nav a", { hasText: /^Book$/ })).toBeVisible();
});
