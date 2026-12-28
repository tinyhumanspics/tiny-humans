import { expect, test, type Page } from "@playwright/test";
import type { FamilyGallery } from "@/lib/gallery/types";

// Black and white picks (owner, Dec 20): on a photo they chose, some free (1 since Dec 26), each one after that asked first
// once ($5, added to their balance; paid right after they send when they paid in full), and said again when they send.
// The server is faked (no database in e2e).
const id = "22222222-2222-4222-8222-222222222222";
const photos = Array.from({ length: 6 }, (_, i) => ({ id: `P${i + 1}`, section: null, name: `DSC0200${i + 1}` }));
const peek: FamilyGallery = { id, stage: "peek", closedOn: null, babyName: "Luna", welcome: { name: "Luna", family: false }, parentName: "Ana", sessionDate: "2026-12-10", bundleName: "Our Little Story", limit: 5, full: false, choosing: true, photos, sections: [], picks: [], sent: [], bw: { ids: [], free: 3, priceCents: 500, payUrl: null }, extrasUrl: null, portfolioUrl: null, final: null, originals: null, review: null };

const PAY = "/pay?b=TH-20261210-2222&s=abc";

async function fakeServer(page: Page, paidInFull = false, free = 3) {
  const state = { picks: [] as string[], bw: [] as string[], sent: false, bodies: [] as unknown[] };
  const view = () => ({ ...peek, picks: state.picks, sent: state.sent ? state.picks : [], stage: state.sent ? "editing" : "peek", choosing: !state.sent, bw: { ...peek.bw!, free, ids: state.bw, payUrl: paidInFull ? PAY : null } });
  await page.route("**/pay?*", (route) => route.fulfill({ contentType: "text/html", body: "<h1>Card payment</h1>" }));
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [{ id, babyName: "Luna", sessionDate: "2026-12-10", stage: "peek" }] } }));
  await page.route(`**/api/gallery/${id}?*`, (route) => route.fulfill({ json: { gallery: view() } }));
  await page.route(`**/api/gallery/${id}/picks`, (route) => {
    const body = route.request().postDataJSON() as { itemId: string; chosen?: boolean; bw?: boolean };
    state.bodies.push(body);
    if (body.bw !== undefined) state.bw = body.bw ? [...state.bw.filter((x) => x !== body.itemId), body.itemId] : state.bw.filter((x) => x !== body.itemId);
    else if (body.chosen) state.picks = [...state.picks, body.itemId];
    else {
      state.picks = state.picks.filter((x) => x !== body.itemId);
      state.bw = state.bw.filter((x) => x !== body.itemId);
    }
    return route.fulfill({ json: { picks: state.picks, limit: peek.limit, bw: state.bw } });
  });
  await page.route(`**/api/gallery/${id}/send?*`, (route) => ((state.sent = true), route.fulfill({ json: { gallery: view() } })));
  return state;
}

const filter = (page: Page, n: number) => page.getByRole("list", { name: "Your photos" }).getByRole("listitem").nth(n - 1).locator("img").evaluate((img) => getComputedStyle(img).filter);

test("black and white: on a photo they chose, 3 free, then $5 each, asked once and said again when they send", async ({ page }) => {
  const server = await fakeServer(page);
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Luna" })).toBeVisible();
  await expect(page.getByText("Want some in black and white too? Tap B&W on a photo you chose. The first 3 are free, then $5 each.")).toBeVisible();
  // only on a photo they chose
  await expect(page.getByRole("button", { name: /^Black and white, photo/ })).toHaveCount(0);
  for (const n of [1, 2, 3, 4, 5]) await page.getByRole("button", { name: `Choose ${n}`, exact: true }).click();
  await expect(page.getByText("5 of 5 chosen")).toBeVisible();

  await page.getByRole("button", { name: "Black and white, photo 1" }).click();
  await page.getByRole("button", { name: "Black and white, photo 2" }).click();
  await expect(page.getByRole("button", { name: "Black and white, photo 1" })).toHaveAttribute("aria-pressed", "true");
  // the tag says it; the photo itself stays in color (owner, Dec 27)
  await expect(page.getByRole("button", { name: "Black and white, photo 1" })).toHaveText("✓ B&W");
  await expect(page.getByRole("button", { name: "Black and white, photo 3" })).toHaveText("B&W");
  expect(await filter(page, 1)).toBe("none");
  await expect(page.getByText("Photos stay in color here. Your finished gallery will have both versions.")).toBeVisible();
  await expect(page.getByText("Black and white: 2 of 3 free")).toBeVisible();

  // full screen too, and the photo stays in color there
  await page.getByRole("button", { name: "Open photo 3", exact: true }).click();
  const full = page.getByRole("dialog");
  await full.getByRole("button", { name: "Black and white", exact: true }).click();
  await expect(full.getByRole("button", { name: "Black and white", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await full.locator("img").evaluate((img) => getComputedStyle(img).filter)).toBe("none");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Black and white: 3 of 3 free")).toBeVisible();

  // going past the free 3 is asked first: "Just in color" changes nothing
  await page.getByRole("button", { name: "Black and white, photo 4" }).click();
  const ask = page.getByRole("dialog", { name: "Black and white past 3: $5 each" });
  await expect(ask).toContainText("Your first 3 black and white photos are free. Each one after that is $5, added to your balance.");
  await ask.getByRole("button", { name: "Just in color" }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Black and white, photo 4" })).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => server.bw.length).toBe(3);

  await page.getByRole("button", { name: "Black and white, photo 4" }).click();
  await ask.getByRole("button", { name: "Yes, add it" }).click();
  await expect(page.getByRole("button", { name: "Black and white, photo 4" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Black and white: 4. 1 × $5 = $5 added to your balance")).toBeVisible();
  // back to color needs no question, and once they said yes they aren't asked again (owner, Dec 20: "one time")
  await page.getByRole("button", { name: "Black and white, photo 1" }).click();
  await expect(page.getByText("Black and white: 3 of 3 free")).toBeVisible();
  await page.getByRole("button", { name: "Black and white, photo 1" }).click();
  await expect(page.getByText("Black and white: 4. 1 × $5 = $5 added to your balance")).toBeVisible();
  await page.getByRole("button", { name: "Black and white, photo 5" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Black and white: 5. 2 × $5 = $10 added to your balance")).toBeVisible();
  await page.getByRole("button", { name: "Black and white, photo 5" }).click();
  await expect.poll(() => [...server.bw].sort()).toEqual(["P1", "P2", "P3", "P4"]);

  await page.getByRole("button", { name: "Send my picks" }).click();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toContainText("You chose 5 photos. Once you send them we start editing, and you can't change them after that. 4 in black and white: $5 added to your balance.");
  await page.getByRole("button", { name: "Yes, send them" }).click();
  await expect(page.getByRole("button", { name: "Send my picks" })).toHaveCount(0);
  // sent: the black and white ones keep their tag, and can't change
  await expect(page.getByRole("button", { name: /^Black and white, photo/ })).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Black and white, photo 1" })).toHaveAttribute("aria-disabled", "true");
  expect(await filter(page, 1)).toBe("none");
  expect(server.bodies.filter((b) => (b as { bw?: boolean }).bw !== undefined)).toHaveLength(8);
});

test("paid in full: black and white past the free ones are paid right after they send (owner, Dec 20)", async ({ page }) => {
  const server = await fakeServer(page, true);
  await page.goto("/gallery");
  for (const n of [1, 2, 3, 4]) await page.getByRole("button", { name: `Choose ${n}`, exact: true }).click();
  for (const n of [1, 2, 3]) await page.getByRole("button", { name: `Black and white, photo ${n}` }).click();
  await expect(page.getByText("Black and white: 3 of 3 free")).toBeVisible();
  await page.getByRole("button", { name: "Black and white, photo 4" }).click();
  const ask = page.getByRole("dialog", { name: "Black and white past 3: $5 each" });
  await expect(ask).toContainText("Your first 3 black and white photos are free. Each one after that is $5. You pay for them when you send your picks.");
  await ask.getByRole("button", { name: "Yes, add it" }).click();
  await expect(page.getByText("Black and white: 4. 1 × $5 = $5, paid when you send")).toBeVisible();
  await expect.poll(() => server.bw.length).toBe(4);

  await page.getByRole("button", { name: "Send my picks" }).click();
  const confirm = page.getByRole("dialog", { name: "Send your picks?" });
  await expect(confirm).toContainText("4 in black and white: $5. You pay it right after you send.");
  await confirm.getByRole("button", { name: "Send and pay $5" }).click();
  // straight to the payment page (the pay link charges just what's owed)
  await expect(page).toHaveURL(/\/pay\?b=TH-20261210-2222/);
  await expect(page.getByRole("heading", { name: "Card payment" })).toBeVisible();
  expect(server.sent).toBe(true);
});

test("1 free (owner, Dec 26): the first one costs nothing, the second asks first", async ({ page }) => {
  const server = await fakeServer(page, true, 1);
  await page.goto("/gallery");
  await expect(page.getByText("Want one in black and white too? Tap B&W on a photo you chose. The first one is free, then $5 each.")).toBeVisible();
  for (const n of [1, 2]) await page.getByRole("button", { name: `Choose ${n}`, exact: true }).click();
  await page.getByRole("button", { name: "Black and white, photo 1" }).click();
  await expect(page.getByText("Black and white: 1 of 1 free")).toBeVisible();
  await page.getByRole("button", { name: "Black and white, photo 2" }).click();
  const ask = page.getByRole("dialog", { name: "More in black and white: $5 each" });
  await expect(ask).toContainText("Your first black and white photo is free. Each one after that is $5. You pay for them when you send your picks.");
  await ask.getByRole("button", { name: "Yes, add it" }).click();
  await expect(page.getByText("Black and white: 2. 1 × $5 = $5, paid when you send")).toBeVisible();
  await expect.poll(() => server.bw.length).toBe(2);
});
