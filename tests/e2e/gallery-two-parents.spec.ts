import { expect, test, type Page } from "@playwright/test";
import type { FamilyGallery } from "@/lib/gallery/types";

// Two parents on one gallery (owner, Dec 27): they share one list of hearts, or split the photos and each sends their
// own. The server is faked (no database in e2e); its rules are in tests/unit/gallery-parents.test.ts.
const id = "44444444-4444-4444-8444-444444444444";
const PAY = "/pay?b=TH-20261220-4444&s=abc";
const photos = Array.from({ length: 6 }, (_, i) => ({ id: `P${i + 1}`, section: null, name: `DSC0400${i + 1}` }));
type Partner = NonNullable<FamilyGallery["partner"]>;
const partner = (over: Partial<Partner> = {}): Partner => ({ name: "Ana", second: true, split: true, limit: 3, picks: ["P1"], sent: false, waiting: true, ...over });
const peek: FamilyGallery = { id, stage: "peek", closedOn: null, babyName: "Leo", welcome: { name: "Leo", family: false }, parentName: "Daniel", sessionDate: "2026-12-20", bundleName: "Our Little Story", limit: 2, full: false, choosing: true, photos, sections: [], picks: [], sent: [], payFirst: null, bw: { ids: [], free: 1, priceCents: 500, payUrl: null }, partner: partner(), extrasUrl: null, portfolioUrl: null, final: null, originals: null, review: null };

async function fakeServer(page: Page, start: Partial<FamilyGallery> = {}) {
  const state = { g: { ...peek, ...start }, refuse: "" };
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [{ id, babyName: "Leo", sessionDate: "2026-12-20", stage: "peek" }] } }));
  await page.route(`**/api/gallery/${id}?*`, (route) => route.fulfill({ json: { gallery: state.g } }));
  await page.route(`**/api/gallery/${id}/picks`, (route) => {
    const { itemId, chosen } = route.request().postDataJSON() as { itemId: string; chosen: boolean };
    if (itemId === state.refuse) {
      state.g = { ...state.g, partner: { ...state.g.partner!, picks: [...state.g.partner!.picks, itemId] } };
      return route.fulfill({ status: 409, json: { error: "other" } });
    }
    const picks = chosen ? [...state.g.picks, itemId] : state.g.picks.filter((x) => x !== itemId);
    state.g = { ...state.g, picks };
    return route.fulfill({ json: { picks, limit: state.g.limit, bw: [], theirs: state.g.partner!.picks } });
  });
  await page.route(`**/api/gallery/${id}/send?*`, (route) => {
    state.g = { ...state.g, stage: "editing", choosing: false, sent: state.g.picks };
    return route.fulfill({ json: { gallery: state.g } });
  });
  return state;
}
const choose = (page: Page, n: number) => page.getByRole("button", { name: `Choose ${n}`, exact: true });
const message = (page: Page) => page.locator("body > p[role=status]");

test("split: their own number; the other parent's photo is marked and can't be chosen twice", async ({ page }) => {
  const server = await fakeServer(page);
  await page.goto("/gallery");
  await expect(page.getByText("You choose 2 and Ana chooses 3. The ones Ana chose are marked, so nobody picks the same photo twice.")).toBeVisible();
  await expect(page.getByText("Ana: 1 of 3 chosen so far")).toBeVisible();
  const taken = page.getByRole("button", { name: "Ana chose it 1", exact: true });
  await expect(taken).toHaveAttribute("aria-disabled", "true");
  await taken.dispatchEvent("click");
  await expect(message(page)).toHaveText("Ana already chose this one. You'll have it in the finished gallery too.");
  await expect(page.getByText("0 of 2 chosen")).toBeVisible();

  // Ana took photo 3 a second before: it's marked, and nothing was chosen
  server.refuse = "P3";
  await choose(page, 3).click();
  await expect(page.getByRole("button", { name: "Ana chose it 3", exact: true })).toBeVisible();
  await expect(page.getByText("0 of 2 chosen")).toBeVisible();

  await choose(page, 2).click();
  await choose(page, 4).click();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Send my picks" }).click();
  const ask = page.getByRole("dialog", { name: "Send your picks?" });
  await expect(ask).toContainText("You chose 2 photos, and you can't change them after you send. We start editing once Ana sends too.");
  await ask.getByRole("button", { name: "Yes, send them" }).click();
  await expect(page.getByRole("heading", { name: "Your picks are in" })).toBeVisible();
  await expect(page.getByText("We start editing as soon as Ana sends too.")).toBeVisible();
  await expect(page.getByText("3 to 5 days")).toHaveCount(0);
  // only their own two photos stay on the page
  await expect(page.getByRole("list", { name: "Your photos" }).getByRole("listitem")).toHaveCount(2);

  // Ana sent hers too
  server.g = { ...server.g, partner: partner({ sent: true, waiting: false }) };
  await page.reload();
  await expect(page.getByRole("heading", { name: "We're editing your photos" })).toBeVisible();
});

test("together: one list, with whose heart it is; sending says it's for both", async ({ page }) => {
  const server = await fakeServer(page, { limit: 4, picks: ["P1", "P2"], partner: partner({ split: false, limit: 4, picks: ["P1"], waiting: false }) });
  await page.goto("/gallery");
  await expect(page.getByText("You and Ana share this list. You both see the same hearts, and either one of you can send it.")).toBeVisible();
  await expect(page.getByText("2 of 4 chosen")).toBeVisible();
  const tiles = page.getByRole("list", { name: "Your photos" }).getByRole("listitem");
  await expect(tiles.nth(0).getByText("Ana", { exact: true })).toBeVisible();
  await expect(tiles.nth(1).getByText("Ana", { exact: true })).toHaveCount(0);
  // Ana's hearts show up when they come back to the page
  server.g = { ...server.g, picks: ["P1", "P2", "P5"], partner: { ...server.g.partner!, picks: ["P1", "P5"] } };
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("3 of 4 chosen")).toBeVisible();
  // either one can take a heart off, also the other one's
  await choose(page, 1).click();
  await expect(page.getByText("2 of 4 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Send my picks" }).click();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toContainText("You share this list with Ana, so this sends it for both of you.");
});

test("the balance isn't paid: the second parent reads that either one can pay it", async ({ page }) => {
  await fakeServer(page, { payFirst: { cents: 24900, url: PAY } });
  await page.goto("/gallery");
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  const ask = page.getByRole("dialog", { name: "The balance comes first" });
  await expect(ask).toContainText("There's still $249 to pay for this session, and you or Ana can pay it.");
  await expect(ask.getByRole("link", { name: "Pay $249" })).toHaveAttribute("href", PAY);
});
