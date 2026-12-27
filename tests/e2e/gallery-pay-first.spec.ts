import { expect, test, type Page } from "@playwright/test";
import type { FamilyGallery } from "@/lib/gallery/types";

// "Ask them to pay first" (owner, Dec 26): while they owe their balance, the sneak peek shows small previews and
// hearts; opening a photo, sending their picks or downloading asks them to pay. The server is faked (no database in e2e).
const id = "33333333-3333-4333-8333-333333333333";
const PAY = "/pay?b=TH-20261220-3333&s=abc";
const photos = Array.from({ length: 6 }, (_, i) => ({ id: `P${i + 1}`, section: null, name: `DSC0300${i + 1}` }));
const peek: FamilyGallery = { id, stage: "peek", closedOn: null, babyName: "Leo", welcome: { name: "Leo", family: false }, parentName: "Ana", sessionDate: "2026-12-20", bundleName: "Our Little Story", limit: 3, full: false, choosing: true, photos, sections: [], picks: [], sent: [], payFirst: { cents: 24900, url: PAY }, bw: { ids: [], free: 1, priceCents: 500, payUrl: PAY }, extrasUrl: null, portfolioUrl: null, final: null, originals: null, review: null };

async function fakeServer(page: Page, over: Partial<FamilyGallery> = {}) {
  const state = { paid: false, picks: [] as string[], sent: 0, big: 0, files: 0 };
  const view = () => ({ ...peek, ...over, picks: state.picks, payFirst: state.paid ? null : peek.payFirst });
  await page.route("**/pay?*", (route) => ((state.paid = true), route.fulfill({ contentType: "text/html", body: "<h1>Card payment</h1>" })));
  await page.route("**/api/gallery/photo/**", (route) => {
    if (route.request().url().includes("size=view")) state.big++;
    return route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" });
  });
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [{ id, babyName: "Leo", sessionDate: "2026-12-20", stage: "peek" }] } }));
  await page.route(`**/api/gallery/${id}?*`, (route) => route.fulfill({ json: { gallery: view() } }));
  await page.route(`**/api/gallery/${id}/picks`, (route) => {
    const { itemId, chosen } = route.request().postDataJSON() as { itemId: string; chosen: boolean };
    state.picks = chosen ? [...state.picks, itemId] : state.picks.filter((x) => x !== itemId);
    return route.fulfill({ json: { picks: state.picks, limit: peek.limit, bw: [] } });
  });
  await page.route(`**/api/gallery/${id}/send?*`, (route) => (state.sent++, route.fulfill({ status: 402, json: { error: "unpaid" } })));
  await page.route(`**/api/gallery/${id}/downloads`, (route) => (state.files++, route.fulfill({ status: 402, json: { error: "unpaid" } })));
  return state;
}

test("not paid yet: a tapped photo asks them to pay instead of opening; hearts work; Send asks too; paid, it opens", async ({ page }) => {
  const server = await fakeServer(page);
  await page.goto("/gallery");
  await expect(page.getByRole("list", { name: "Your photos" }).getByRole("listitem")).toHaveCount(6);
  const see = page.getByRole("dialog", { name: "Pay your balance to see your photos big" });
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  await expect(see).toContainText("You still have $249 to pay. Once it's paid, you can open every photo big and send us your picks.");
  await expect(see.getByRole("link", { name: "Pay $249" })).toHaveAttribute("href", PAY);
  // the big photo was never asked for
  await expect(page.getByRole("button", { name: "All photos" })).toHaveCount(0);
  expect(server.big).toBe(0);
  await see.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // hearts still work on the small previews, and are saved
  await page.getByRole("button", { name: "Choose 1", exact: true }).click();
  await page.getByRole("button", { name: "Choose 2", exact: true }).click();
  await expect(page.getByText("2 of 3 chosen")).toBeVisible();
  await expect.poll(() => server.picks).toEqual(["P1", "P2"]);
  await page.getByRole("button", { name: "Send my picks" }).click();
  const send = page.getByRole("dialog", { name: "Pay your balance to send your picks" });
  await expect(send).toBeVisible();
  expect(server.sent).toBe(0);

  await send.getByRole("link", { name: "Pay $249" }).click();
  await expect(page.getByRole("heading", { name: "Card payment" })).toBeVisible();
  await page.goto("/gallery");
  await expect(page.getByText("2 of 3 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Open photo 2" }).getByRole("button", { name: "All photos" })).toBeVisible();
  await expect.poll(() => server.big).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Send my picks" }).click();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toBeVisible();
});

test("they paid somewhere else (the email's button): the open page notices when they come back to it", async ({ page }) => {
  const server = await fakeServer(page);
  await page.goto("/gallery");
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  server.paid = true;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Open photo 1" }).getByRole("button", { name: "All photos" })).toBeVisible();
});

test("the RAW files wait for the payment too; with the full gallery there are no picks to send", async ({ page }) => {
  const server = await fakeServer(page, { full: true, choosing: false, bw: null, originals: { count: 6, raw: true } });
  await page.goto("/gallery");
  await page.getByRole("button", { name: /Download/ }).first().click();
  const ask = page.getByRole("dialog", { name: "Pay your balance to download your files" });
  await expect(ask).toContainText("You still have $249 to pay. Once it's paid, you can open every photo big.");
  await expect(ask).not.toContainText("picks");
  expect(server.files).toBe(0);
});

test("back from paying: a button to their photos, paid or not", async ({ page }) => {
  await page.goto("/pay/status?s=paid&g=1");
  await expect(page.getByText("Your payment is complete. Your photos are waiting in your gallery.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open my photos" })).toHaveAttribute("href", "/gallery");
  await page.goto("/pay/status?s=cancelled&g=1");
  await expect(page.getByRole("heading", { name: "No payment was made" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open my photos" })).toBeVisible();
});
