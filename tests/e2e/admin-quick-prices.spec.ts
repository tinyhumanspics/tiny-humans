import { expect, test } from "@playwright/test";
import type { AdminBundle } from "@/lib/pricing/types";
import { defaultSettings } from "@/lib/settings/defaults";

/** /admin → Pricing "Quick changes" (owner, Nov 28): change several bundles, save once. */
const base = { description: "", duration: "", people: "", setups: "", features: [] as string[], locationNote: "", active: true, offer: null, extraBaby: null, spanish: null };
const bundles: AdminBundle[] = [
  { ...base, id: "little-moments", name: "Little Moments", price: 249, durationMinutes: 90, photos: "12", sortOrder: 0 },
  { ...base, id: "our-little-story", name: "Our Little Story", price: 349, durationMinutes: 120, photos: "25", sortOrder: 1 },
  { ...base, id: "forever-little", name: "Our Family Story", price: 549, durationMinutes: 210, photos: "35", sortOrder: 2 },
];

test("change two bundles' prices and one length, one Save saves them all", async ({ page }) => {
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { authenticated: true, authConfigured: true, storageConfigured: true } }));
  await page.route("**/api/admin/settings", (route) => route.fulfill({ json: defaultSettings }));
  await page.route("**/api/admin/deposit", (route) => route.fulfill({ json: { settings: null, stripeReady: true, databaseConfigured: true } }));
  await page.route("**/api/admin/pricing", (route) => route.fulfill({ json: { bundles, codes: [], databaseConfigured: true } }));
  const posted: { bundles: { id: string; price: number; durationMinutes: number; photos: string | null }[] }[] = [];
  await page.route("**/api/admin/pricing/quick", async (route) => {
    const body = route.request().postDataJSON();
    posted.push(body);
    const next = bundles.map((b) => {
      const r = body.bundles.find((x: { id: string }) => x.id === b.id);
      return r ? { ...b, price: r.price, durationMinutes: r.durationMinutes, photos: r.photos } : b;
    });
    await route.fulfill({ json: { bundles: next, count: body.bundles.length } });
  });
  await page.goto("/admin/pricing");
  const box = page.locator("div", { has: page.getByRole("heading", { name: "Quick changes" }) }).last();
  const save = box.getByRole("button", { name: /^Save changes/ });
  await expect(save).toBeDisabled();
  await box.getByRole("group", { name: "Little Moments" }).getByLabel("Price ($)").fill("259");
  await box.getByRole("group", { name: "Our Family Story" }).getByLabel("Price ($)").fill("569");
  await box.getByRole("group", { name: "Our Family Story" }).getByLabel("Session (minutes)").fill("240");
  await expect(save).toHaveText("Save changes (2 bundles)");
  await save.click();
  await expect(page.getByText("2 bundles saved.")).toBeVisible();
  expect(posted).toHaveLength(1);
  expect(posted[0].bundles).toEqual([
    { id: "little-moments", price: 259, durationMinutes: 90, photos: "12" },
    { id: "forever-little", price: 569, durationMinutes: 240, photos: "35" },
  ]);
  await expect(save).toBeDisabled();
});
