import { expect, test, type Page } from "@playwright/test";
import type { FamilyGallery, FamilyGalleryItem } from "@/lib/gallery/types";

// The family's gallery (brief 09, session 2): sign in with a code, choose with hearts up to the limit, send.
// The server is faked (no database in e2e); the photo URLs answer with one of the site's own sample pictures.
const item: FamilyGalleryItem = { id: "11111111-1111-4111-8111-111111111111", babyName: "Mateo", sessionDate: "2026-11-29", stage: "peek" };
const photos = [...Array.from({ length: 4 }, (_, i) => ({ id: `P${i + 1}`, section: null })), { id: "F1", section: "Family" }, { id: "F2", section: "Family" }];
const peek: FamilyGallery = { id: item.id, stage: "peek", babyName: "Mateo", parentName: "Maria", sessionDate: "2026-11-29", bundleName: "Our Little Story", limit: 2, full: false, choosing: true, photos, sections: ["Family"], picks: [], sent: [], extrasUrl: null };

async function fakeServer(page: Page, galleries: FamilyGalleryItem[] = [item]) {
  const state = { signedIn: false, picks: [] as string[], sent: false, bodies: [] as unknown[] };
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => (state.signedIn ? route.fulfill({ json: { galleries } }) : route.fulfill({ status: 401, json: { error: "signed_out" } })));
  await page.route("**/api/gallery/code", (route) => {
    state.bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/gallery/login", (route) => {
    const { code } = route.request().postDataJSON() as { code: string };
    if (code !== "482913") return route.fulfill({ status: 400, json: { error: "wrong", left: 4 } });
    state.signedIn = true;
    return route.fulfill({ json: { galleries } });
  });
  await page.route("**/api/gallery/logout", (route) => ((state.signedIn = false), route.fulfill({ json: { ok: true } })));
  await page.route(`**/api/gallery/${item.id}?*`, (route) => route.fulfill({ json: { gallery: { ...peek, picks: state.picks } } }));
  await page.route(`**/api/gallery/${item.id}/picks`, (route) => {
    const { itemId, chosen } = route.request().postDataJSON() as { itemId: string; chosen: boolean };
    if (chosen && state.picks.length >= 2) return route.fulfill({ status: 409, json: { error: "full" } });
    state.picks = chosen ? [...state.picks, itemId] : state.picks.filter((x) => x !== itemId);
    return route.fulfill({ json: { picks: state.picks } });
  });
  await page.route(`**/api/gallery/${item.id}/send?*`, (route) => {
    state.sent = true;
    return route.fulfill({ json: { gallery: { ...peek, stage: "editing", choosing: false, picks: state.picks, sent: state.picks } } });
  });
  return state;
}

test("sign in with the emailed code, choose up to the limit with hearts, and send the picks", async ({ page }) => {
  const server = await fakeServer(page);
  await page.goto("/gallery");
  await expect(page.locator("#meta-pixel")).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("heading", { name: "Your baby's photos are waiting" })).toBeVisible();
  await page.getByLabel("Email").fill("maria@example.com");
  await page.getByRole("button", { name: "Send my code" }).click();
  await expect(page.getByText("If this email has a gallery, we sent a code to")).toBeVisible();
  expect(server.bodies).toEqual([{ email: "maria@example.com", locale: "en" }]);
  await page.getByLabel("Digit 1").fill("111111");
  await page.getByRole("button", { name: "Open my photos" }).click();
  // (Next's route announcer is an empty alert too)
  await expect(page.getByRole("alert").filter({ hasText: "That code doesn't match. 4 tries left." })).toBeVisible();
  // a pasted code fills every box
  await page.getByLabel("Digit 1").fill("482913");
  await expect(page.getByLabel("Digit 6")).toHaveValue("3");
  await page.getByRole("button", { name: "Open my photos" }).click();

  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  const wall = page.getByRole("list", { name: "Your photos" });
  await expect(wall.getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText("0 of 2 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Choose 1", exact: true }).click();
  await page.getByRole("button", { name: "Choose 2", exact: true }).click();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Choose 3", exact: true }).click();
  await expect(page.getByText("You've chosen all 2. Unpick one to swap it, or add extra photos when you send.")).toBeVisible();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await page.getByRole("tab", { name: "Family" }).click();
  await expect(wall.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("tab", { name: "My picks (2)" }).click();
  await expect(wall.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("tab", { name: "All" }).click();

  // full screen (owner, Dec 4): "All photos" goes back; the heart under the photo chooses; arrows and Escape
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "Open photo 1" });
  await expect(viewer.getByText("1 / 6")).toBeVisible();
  const heart = viewer.getByRole("button", { name: "Chosen" });
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await heart.click();
  await expect(viewer.getByRole("button", { name: "Choose", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("1 of 2 chosen")).toBeVisible();
  await viewer.getByRole("button", { name: "Choose", exact: true }).click();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await viewer.getByRole("button", { name: "All photos" }).click();
  await expect(viewer).toHaveCount(0);
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("2 / 6")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("2 / 6")).toHaveCount(0);

  await page.getByRole("button", { name: "Send my picks" }).click();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toContainText("You chose 2 photos. Once you send them we start editing, and you can't change them after that.");
  await page.getByRole("button", { name: "Yes, send them" }).click();
  await expect(page.getByRole("heading", { name: "We're editing your photos" })).toBeVisible();
  await expect(page.getByText("Picks sent. Adrian gets an email with your list.")).toBeVisible();
  await expect(wall.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Send my picks" })).toHaveCount(0);
  expect(server.sent).toBe(true);
  expect([...server.picks].sort()).toEqual(["P1", "P2"]);
});

test("one email with two galleries picks one; Sign out goes back to the email box", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the list");
  const second: FamilyGalleryItem = { id: "22222222-2222-4222-8222-222222222222", babyName: "Lucia", sessionDate: "2025-04-02", stage: "editing" };
  const server = await fakeServer(page, [item, second]);
  server.signedIn = true;
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Your galleries" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Baby Lucia · Apr 2, 2025" })).toBeVisible();
  await page.getByRole("button", { name: "Baby Mateo · Nov 29, 2026" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Send my code" })).toBeVisible();
});
