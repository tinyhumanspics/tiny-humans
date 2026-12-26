import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { AdminBundle, AppliedCode, DiscountCode } from "@/lib/pricing/types";
import { signedInAdmin } from "./fixtures/admin";
import { hydrated } from "./fixtures/hydration";

/**
 * A discount code on /book's details screen (owner, Dec 25): typed under the price or from a link, the price changes
 * right there and it goes with the request. The code check is faked: the test server has no database.
 */

const BABY20: AppliedCode = { code: "BABY20", type: "percent", value: 20, bundleIds: ["our-little-story", "forever-little"], expiresOn: null, maxUses: null };
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const answers = (page: Page, body: object, status = 200) => page.route("**/api/booking/code", (r) => r.fulfill({ status, json: body }));
const box = (page: Page) => page.getByRole("textbox", { name: "Discount code" });
const note = (page: Page) => page.getByRole("status").filter({ hasText: "BABY20" });
/** The details screen for a baby not born yet (no calendar to wait for). */
async function toDetails(page: Page, query = "") {
  await page.goto(`/book?when=due${query}`);
  await hydrated(page, "#request-due");
  await page.locator("#request-due").fill(new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Next: your details" }).click();
  await expect(page.getByRole("heading", { name: "Where should we text you?" })).toBeVisible();
}
async function fillDetails(page: Page) {
  for (const [k, v] of Object.entries({ firstName: "Dana", mobile: "305-555-0122", email: "dana.code@example.com", zip: "33139" })) await page.fill(`#request-${k}`, v);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/booking/funnel", (r) => r.fulfill({ status: 204 }));
  await page.route(/\/api\/booking\/(create|deposit)|stripe\.com/, (r) => r.abort());
});

test("Have a code? under the price: typed, the price changes right there, and it goes with the request", async ({ page }) => {
  await answers(page, { code: BABY20 });
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/booking/request", (r) => (sent.push(r.request().postDataJSON()), r.fulfill({ status: 400, json: { error: "That code was already used with this email.", code: "invalid_request", reason: "code" } })));
  await page.goto("/book?when=due");
  await hydrated(page, "#request-due");
  // nothing about codes next to the bundles (owner, Dec 25)
  await expect(page.getByRole("button", { name: "Have a code?" })).toHaveCount(0);
  await toDetails(page);
  await fillDetails(page);
  await expect(page.locator("form s")).toHaveCount(0);
  await page.getByRole("button", { name: "Have a code?" }).click();
  await expect(box(page)).toBeFocused();
  await box(page).fill("baby20");
  await expect(box(page)).toHaveValue("BABY20");
  // Enter applies the code; it never sends the request
  await box(page).press("Enter");
  await expect(note(page)).toHaveText("✓ BABY20 is on: 20% off");
  await expect(note(page)).toBeFocused();
  await expect(page.locator("form s")).toHaveCount(1);
  expect(sent).toHaveLength(0);
  const scan = await new AxeBuilder({ page }).include("main form").withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);

  await page.getByRole("button", { name: "Request my spot" }).click();
  // refused with the request: it says why, the price is back without it, and they can send again
  await expect(page.getByRole("alert").filter({ hasText: "already used with this email" })).toBeVisible();
  await expect(page.locator("form s")).toHaveCount(0);
  await page.getByRole("button", { name: "Request my spot" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent.map((s) => s.code)).toEqual(["BABY20", undefined]);
});

test("a code typed but not applied is checked before the request goes out", async ({ page }) => {
  await answers(page, { code: BABY20 });
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/booking/request", (r) => (sent.push(r.request().postDataJSON()), r.fulfill({ status: 500, json: {} })));
  await toDetails(page);
  await fillDetails(page);
  await page.getByRole("button", { name: "Have a code?" }).click();
  await box(page).fill("BABY20");
  await page.getByRole("button", { name: "Request my spot" }).click();
  await expect(note(page)).toBeInViewport();
  expect(sent).toHaveLength(0);
  await page.getByRole("button", { name: "Request my spot" }).click();
  await expect.poll(() => sent.map((s) => s.code)).toEqual(["BABY20"]);
});

test("from a link: already on, Remove takes it off, and a wrong code says so", async ({ page }) => {
  await answers(page, { code: BABY20 });
  await toDetails(page, "&bundle=our-little-story&code=BABY20");
  await expect(note(page)).toHaveText("✓ BABY20 is on: 20% off");
  await expect(page.locator("form s")).toHaveCount(1);
  await page.getByRole("button", { name: "Remove" }).click();
  const ask = page.getByRole("button", { name: "Have a code?" });
  await expect(ask).toBeFocused();
  await expect(page.locator("form s")).toHaveCount(0);
  await page.unroute("**/api/booking/code");
  await answers(page, { reason: "notFound" }, 404);
  await ask.click();
  await box(page).fill("BABBY20");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't find that code." })).toBeVisible();
});

test("a code for other bundles says which, and Back takes them there", async ({ page }) => {
  await answers(page, { code: BABY20 });
  await toDetails(page, "&bundle=little-moments&code=BABY20");
  await expect(page.getByText(/^BABY20 works with Our Little Story/)).toBeVisible();
  await expect(page.locator("form s")).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator("#request-due")).toBeVisible();
});

test("an ad's link: the discount shows on the ad page and stays on all the way to the request", async ({ page }) => {
  const checks: string[] = [];
  await page.route("**/api/booking/code", (r) => (checks.push(r.request().postDataJSON().code), r.fulfill({ json: { code: { code: "NEWYEAR15", type: "percent", value: 15, bundleIds: ["little-moments", "our-little-story", "forever-little"], expiresOn: "2099-01-31", maxUses: 5 } satisfies AppliedCode } })));
  await page.goto("/home-sweet-home?code=newyear15&utm_source=meta&th_ad=1");
  await expect(page.locator("[data-code-line]").first()).toHaveText("Your 15% off is already on: NEWYEAR15First 5 families only");
  const cards = page.locator("#bundles article");
  await expect(cards.first().locator("s")).toHaveCount(1);
  await expect(cards.first()).toContainText("First 5 families only");
  await expect(cards.first()).toContainText("Offer ends: January 31, 2099");
  // "Check dates" keeps the code, with the ad's own tags
  const cta = page.locator("#top").getByRole("link", { name: "Check dates" }).first();
  await expect(cta).toHaveAttribute("href", /\/book\?.*code=newyear15.*utm_source=meta/);
  // the menu's Bundles has no code in its address: the visit still knows it, without asking again
  await page.goto("/bundles");
  await expect(page.locator("[data-code-line]")).toBeVisible();
  await expect(page.locator("article s").first()).toBeVisible();
  await page.goto("/book?when=due&bundle=our-little-story");
  await expect(page.locator("[data-code-line]")).toHaveText("NEWYEAR15 is on: 15% offFirst 5 families only");
  await expect(page.locator("main s")).toHaveCount(1);
  await toDetails(page, "&bundle=our-little-story");
  await expect(page.getByRole("status").filter({ hasText: "✓ NEWYEAR15 is on: 15% off" })).toBeVisible();
  expect(checks).toEqual(["NEWYEAR15"]);
  // "Remove" is for the whole visit
  await page.getByRole("button", { name: "Remove" }).click();
  await page.goto("/bundles");
  await hydrated(page, "article a");
  await expect(page.locator("[data-code-line]")).toHaveCount(0);
});

test.describe("with motion on", () => {
  test.use({ reducedMotion: "no-preference" });
  test("each screen opens at its top, with the code in view, and so does Back", async ({ page }) => {
    await answers(page, { code: BABY20 });
    await toDetails(page, "&bundle=our-little-story&code=BABY20");
    await expect(page.locator("#request-title")).toBeInViewport();
    await expect(note(page)).toBeInViewport();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByRole("heading", { name: "When should we come?" })).toBeInViewport();
  });
});

test("Pricing: Copy ad link and Copy booking link have the code already on", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "android-chrome", "One browser covers the owner area");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signedInAdmin(page);
  const base = { description: "", duration: "", people: "", setups: "", features: [] as string[], locationNote: "", active: true, offer: null, extraBaby: null, spanish: null };
  const bundles: AdminBundle[] = [{ ...base, id: "our-little-story", name: "Our Little Story", price: 349, durationMinutes: 150, photos: "15", sortOrder: 0 }];
  const codes: DiscountCode[] = [{ id: "c1", code: "BABY20", type: "percent", value: 20, bundleIds: ["our-little-story"], active: true, expiresOn: null, maxUses: null, onePerEmail: true, internalNote: null, category: null, usesCount: 0, heldCount: 0, createdAt: "2026-12-25T12:00:00Z" }];
  await page.route("**/api/admin/pricing", (r) => r.fulfill({ json: { bundles, codes, databaseConfigured: true } }));
  await page.goto("/admin/pricing");
  await page.getByRole("button", { name: "Copy booking link" }).click();
  await expect(page.getByText(/It opens the request page with BABY20 already on/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/book\?code=BABY20$/);
  await page.getByRole("button", { name: "Copy ad link" }).click();
  await expect(page.getByText(/It opens the ad page with BABY20 already on/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/home-sweet-home\?code=BABY20$/);
  // the owner sets the percent and how many families can get it; it turns off by itself after that
  const saved: Record<string, unknown>[] = [];
  await page.route("**/api/admin/pricing/codes", (r) => (saved.push(r.request().postDataJSON()), r.fulfill({ json: { codes } })));
  await page.getByRole("button", { name: "Create Discount Code" }).click();
  const form = page.getByRole("group", { name: "New discount code" });
  await form.getByLabel("Code", { exact: true }).fill("newyear15");
  await form.getByLabel("Percent off").fill("15");
  await form.getByLabel("How many families can get it (optional)").fill("5");
  await form.getByLabel("Our Little Story").check();
  await form.getByRole("button", { name: "Save code" }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({ code: "NEWYEAR15", type: "percent", value: 15, maxUses: 5, bundleIds: ["our-little-story"], active: true });
});
