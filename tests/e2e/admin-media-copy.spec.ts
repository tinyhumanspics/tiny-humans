import { expect, test } from "@playwright/test";
import { emptyThemeMedia } from "@/config/media";
import { defaultSettings, parseSettings } from "@/lib/settings/defaults";
import type { SiteSettings } from "@/lib/settings/types";

/** Owner, Nov 16: /admin → Photos copies one theme's pictures into another (Thanksgiving's on Christmas for now). */
test("Photos: copy every picture from one theme into another, after a confirm", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser is enough for the owner area.");
  const top = { id: "top-1", src: "/portfolio/tiny-toes.jpg", width: 1200, height: 800, title: "Tiny toes", alt: "Tiny toes", caption: "", spanish: null };
  const thanksgiving = { ...emptyThemeMedia(), landing: [null, null, top] };
  let saved: SiteSettings = { ...(parseSettings(defaultSettings) as SiteSettings), themeId: "thanksgiving" };
  saved = { ...saved, media: { ...saved.media, thanksgiving } };
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { authenticated: true, authConfigured: true, storageConfigured: true } }));
  await page.route("**/api/admin/settings", async (route) => {
    if (route.request().method() === "PUT") saved = { ...(route.request().postDataJSON() as SiteSettings), updatedAt: "2026-11-16T12:00:00.000Z" };
    await route.fulfill({ json: saved });
  });
  await page.goto("/admin/photos");
  await page.getByRole("button", { name: "Christmas", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copy into Christmas" })).toBeDisabled();
  await page.getByLabel("Copy all pictures from").selectOption({ label: "Thanksgiving" });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Copy into Christmas" }).click();
  await expect(page.getByText("Christmas now has all of Thanksgiving's pictures.")).toBeVisible();
  expect(saved.media.christmas?.landing[2]?.id).toBe("top-1");
  expect(saved.media.thanksgiving?.landing[2]?.id).toBe("top-1");
});

/** Owner, Dec 13: candid photos are added per theme and copied to the next one, like the rest. */
test("Photos: add candid photos to a theme, then copy only those into another", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser is enough for the owner area.");
  const pic = (id: string) => ({ id, src: "/portfolio/tiny-toes.jpg", width: 1200, height: 800, title: id, alt: id, caption: "", spanish: null });
  let saved: SiteSettings = { ...(parseSettings(defaultSettings) as SiteSettings), themeId: "christmas" };
  saved = { ...saved, media: { newYear: { ...emptyThemeMedia(), landing: [null, null, pic("new-year-top")] } } };
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { authenticated: true, authConfigured: true, storageConfigured: true } }));
  await page.route("**/api/admin/photos", (route) => route.fulfill({ json: { src: "/portfolio/family-hands.jpg" } }));
  await page.route("**/api/admin/settings", async (route) => {
    if (route.request().method() === "PUT") saved = { ...(route.request().postDataJSON() as SiteSettings), updatedAt: "2026-12-13T12:00:00.000Z" };
    await route.fulfill({ json: saved });
  });
  await page.goto("/admin/photos");
  const candid = page.locator("details").filter({ has: page.getByRole("heading", { name: "Portfolio Page: Candid photos" }) });
  await candid.locator("summary").click();
  await expect(candid).toContainText("No candid photos yet: visitors only see the baby photos until you add one.");
  // nothing to copy from yet, and nothing about the ad page here
  await expect(candid.getByLabel("Copy the candid photos from")).toHaveCount(0);
  await expect(candid).not.toContainText("Ad page (/home-sweet-home)");
  await candid.getByLabel("Add pictures to the candid photos").setInputFiles(["public/portfolio/family-hands.jpg", "public/portfolio/first-smile.jpg"]);
  await expect(page.getByText("2 pictures added at the start of the candid photos. It's live on the website now.")).toBeVisible();
  expect(saved.media.christmas?.candid?.map((p) => p.title)).toEqual(["family hands", "first smile"]);
  expect(saved.media.christmas?.sections).toBeNull();

  await page.getByRole("button", { name: "New Year", exact: true }).click();
  const from = candid.getByLabel("Copy the candid photos from");
  await expect(from.locator("option")).toHaveText(["Choose a theme", /Christmas/]);
  await from.selectOption({ index: 1 });
  await candid.getByRole("button", { name: /^Copy into New Year/ }).click();
  await expect(page.getByText("New Year now has Christmas's candid photos.")).toBeVisible();
  expect(saved.media.newYear?.candid).toEqual(saved.media.christmas?.candid);
  // the theme keeps its other pictures
  expect(saved.media.newYear?.landing[2]?.id).toBe("new-year-top");

  await candid.getByRole("button", { name: "Edit Portfolio Page: Candid photos Image 1", exact: true }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Remove from the gallery" }).click();
  await expect(page.getByText("Image 1 removed.")).toBeVisible();
  expect(saved.media.newYear?.candid).toHaveLength(1);
  expect(saved.media.christmas?.candid).toHaveLength(2);
});

/** Owner, Dec 14: the candid photos box on /book has its own picture, added later; other themes use the Original's. */
test("Photos: the Big box picture is added, shown on other themes and removed", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser is enough for the owner area.");
  let saved: SiteSettings = parseSettings(defaultSettings) as SiteSettings;
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { authenticated: true, authConfigured: true, storageConfigured: true } }));
  await page.route("**/api/admin/photos", (route) => route.fulfill({ json: { src: "/portfolio/family-hands.jpg" } }));
  await page.route("**/api/admin/settings", async (route) => {
    if (route.request().method() === "PUT") saved = { ...(route.request().postDataJSON() as SiteSettings), updatedAt: "2026-12-14T12:00:00.000Z" };
    await route.fulfill({ json: saved });
  });
  await page.goto("/admin/photos");
  const box = page.locator("details").filter({ has: page.getByRole("heading", { name: "Booking Page: Big box" }) });
  await expect(box.locator("summary")).toContainText("no picture yet");
  await box.locator("summary").click();
  await expect(box).toContainText("No picture yet: the box shows only its words");
  await box.getByLabel("Add Booking Page: Big box Candid photo").setInputFiles("public/portfolio/family-hands.jpg");
  await expect(box.locator("summary")).toContainText("1 picture · yours");
  expect(saved.media.default?.bigBox[0]?.src).toBe("/portfolio/family-hands.jpg");
  await page.getByRole("button", { name: "Christmas", exact: true }).click();
  await expect(box).toContainText(/Same as the .+ theme/);
  await page.getByRole("button", { name: /^(Original|Default)/ }).first().click();
  await box.getByRole("button", { name: /^Edit Booking Page/ }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Remove picture" }).click();
  await expect(box.locator("summary")).toContainText("no picture yet");
  expect(saved.media.default?.bigBox).toEqual([null]);
});
