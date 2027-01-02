import { expect, test, type Page } from "@playwright/test";
import { hydrated } from "./fixtures/hydration";

/** Tiny Life at Home (owner, Nov 28): the add-on on a newborn bundle on /book, and the family's details after paying. */

test.beforeEach(async ({ page }) => {
  await page.route("**/api/booking/funnel", (r) => r.fulfill({ status: 204 }));
  await page.route(/\/api\/booking\/(create|deposit\/(?!status|home))|stripe\.com/, (r) => r.abort());
});

/** Two months ahead, a day of this browser's own, and its first time: book-request.spec takes its days next month, and in February, with fewer open days, both took the same one (Jan 1). */
async function pickLateTime(page: Page) {
  await expect(page.locator('[role="grid"]')).toHaveAttribute("aria-busy", "false");
  for (let month = 0; month < 2; month++) {
    await page.getByRole("button", { name: "Next month" }).click();
    await expect(page.locator('[role="grid"]')).toHaveAttribute("aria-busy", "false");
  }
  const open = page.locator('button[aria-label*="time available"], button[aria-label*="times available"]');
  const slot = { "iphone-safari": 1, "android-chrome": 2, "desktop-chrome": 3 }[test.info().project.name] ?? 1;
  await open.nth((await open.count()) - slot).click();
  const time = page.locator('label[for^="time-"]').first();
  await time.click();
  await expect(page.locator('input[id^="time-"]:checked')).toHaveCount(1);
}

test("Our Little Story + candid photos: longer times, +$130 on the price, no tiny movie, sent with the request; never on Tiny Life", async ({ page }) => {
  const asked: string[] = [];
  const posted: Record<string, unknown>[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/booking/availability")) asked.push(r.url());
    if (r.url().includes("/api/booking/request") && r.method() === "POST") posted.push(r.postDataJSON());
  });
  // in main: while the page streams in, React keeps a hidden copy outside it (CI, Dec 14: a slow computer saw both)
  const main = page.locator("main");
  await page.goto("/book?bundle=our-little-story");
  await hydrated(page, "#request-title");
  // the box right under the bundle (owner, Dec 14): what it adds, one button; no picture until the owner adds one
  await expect(main.getByText("Want candid photos too?")).toBeVisible();
  for (const perk of ["+10 candid photos", "+45 minutes with us"]) await expect(main.getByText(perk, { exact: true })).toBeVisible();
  await expect(main.getByText(/tiny movie/)).toHaveCount(0);
  await page.getByRole("button", { name: "Yes, add it · +$130" }).click();
  await expect(main.getByText("✓ Candid photos added")).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Yes, add it · +$130" }).click();
  await expect.poll(() => asked.some((u) => u.includes("film=1"))).toBe(true);
  await pickLateTime(page);
  await page.getByRole("button", { name: "Next: your details" }).click();
  await expect(page.getByText(/Our Little Story \+ candid photos · \$379/)).toBeVisible();
  await hydrated(page, "#request-firstName");
  for (const [k, v] of Object.entries({ firstName: "Ana", mobile: "305-555-0188", email: "ana.addon@example.com", zip: "33139" })) await page.fill(`#request-${k}`, v);
  await page.waitForTimeout(3200);
  await page.getByRole("button", { name: "Request this time" }).click();
  await expect(page.getByRole("heading", { name: "Request sent, Ana." })).toBeVisible();
  expect(posted[0]).toMatchObject({ bundleId: "our-little-story", film: true });

  await page.goto("/book?bundle=tiny-life-at-home");
  await hydrated(page, "#request-title");
  await expect(page.getByText("Want candid photos too?")).toHaveCount(0);

  // not born yet: there's no day to check, so only the note that it can be added later
  await page.goto("/book?bundle=our-little-story&when=due");
  await hydrated(page, "#request-title");
  await expect(main.getByText("Want candid photos too? You can add them when we set your day.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Yes, add it/ })).toHaveCount(0);
});

test("after paying, Tiny Life asks the family name, how many people (+$75 over 5) and who's joining; no names", async ({ page }) => {
  const REF = "TH-20261205-4821";
  const link = { name: "Maria", backdrops: { allowed: 0, picks: [], propsAllowed: 0, props: [], extraLook: null }, home: { street: "", city: "", zip: "33139", accessNotes: "" }, babies: [{ name: "", gender: "", age: "" }], lifestyle: true, film: { familyName: "", people: 3, groups: [], included: 5, extraCents: 7500, maxExtra: 5 } };
  await page.route("**/api/booking/deposit/status?*", (r) => r.fulfill({ json: { state: "confirmed", booking: { id: REF, reference: REF }, link } }));
  const saved: Record<string, unknown>[] = [];
  await page.route("**/api/booking/deposit/home", (r) => {
    saved.push(r.request().postDataJSON());
    return r.fulfill({ json: { home: { street: "1500 Bay Rd", city: "Miami Beach", zip: "33139", accessNotes: "" }, babies: [{ name: "", gender: "", age: "2–4 weeks" }] } });
  });
  await page.goto(`/book?bundle=tiny-life-at-home&deposit=${REF}&k=test&paid=1`);
  await hydrated(page, "#link-street");
  await expect(page.getByLabel("Baby's name (optional)")).toHaveCount(0);
  await page.fill("#link-street", "1500 Bay Rd");
  await page.fill("#link-city", "Miami Beach");
  await page.fill("#link-family-name", "The Morales Family");
  // by keyboard: open on the first age, one down, Enter
  await page.focus("#link-age-0");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#link-age-0")).toHaveText("2–4 weeks");
  await expect(page.getByText("3 of 5 people, counting baby. Each extra person is +$75, paid after your session.")).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "One more" }).click();
  await expect(page.getByText("6 people, counting baby: 1 extra × $75 = $75, added to what you pay after your session.")).toBeVisible();
  await page.locator("label", { hasText: "Parents" }).first().click();
  await page.locator("label", { hasText: "Siblings" }).first().click();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("The Morales Family. 6 people, counting baby. Parents, Siblings.", { exact: false })).toBeVisible();
  expect(saved[0]).toMatchObject({ b: REF, familyName: "The Morales Family", people: 6, groups: ["parents", "siblings"] });
});
