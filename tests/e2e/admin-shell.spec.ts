import { expect, test } from "@playwright/test";
import { signedInAdmin } from "./fixtures/admin";

/**
 * The website's header and footer are for the public pages only: the owner area has neither (footer: owner, Nov 24;
 * header with Home, Portfolio…: owner, Dec 15), on a phone or a computer.
 */
test("no site header or footer in the owner area, signed in or not; the website keeps both", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "iphone-safari", "Chrome on a phone and a computer covers the owner area");
  const phone = testInfo.project.name !== "desktop-chrome";
  await page.goto("/admin");
  await expect(page.locator("#admin-password")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);

  await signedInAdmin(page);
  for (const path of ["/admin", "/admin/shoots/poses"]) {
    await page.goto(path);
    // the owner area's own menu: a Menu button on a phone
    await expect(phone ? page.getByRole("button", { name: "Menu" }) : page.getByRole("navigation", { name: "Owner area" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }), path).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Portfolio" }), path).toHaveCount(0);
    await expect(page.getByRole("contentinfo"), path).toHaveCount(0);
  }

  await page.goto("/bundles");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
});
