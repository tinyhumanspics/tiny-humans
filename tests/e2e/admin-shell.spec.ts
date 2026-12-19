import { expect, test } from "@playwright/test";
import { signedInAdmin } from "./fixtures/admin";

/**
 * The website's header and footer are for the public pages only: the owner area has neither (footer: owner, Nov 24;
 * header with Home, Portfolio…: owner, Dec 15), on a phone or a computer.
 */
test("no site header or footer in the owner area, signed in or not; the website keeps both", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "iphone-safari", "Chrome on a phone and a computer covers the owner area");
  await page.goto("/admin");
  await expect(page.locator("#admin-password")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);

  await signedInAdmin(page);
  for (const path of ["/admin", "/admin/shoots/poses"]) {
    await page.goto(path);
    // the owner area's own menu (Layout A, owner Dec 16): a bar at the bottom on a phone, down the left on a computer
    await expect(page.getByRole("navigation", { name: "Owner area" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }), path).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Portfolio" }), path).toHaveCount(0);
    await expect(page.getByRole("contentinfo"), path).toHaveCount(0);
  }

  await page.goto("/bundles");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
});

/**
 * Layout A (owner, Dec 16): five places with icons, To do · Dashboard · Families · Booking · Website. A place with three
 * sections shows them in a row at the top on a phone, and under it down the left on a computer.
 */
test("the menu: five places, the open one marked, and its three sections", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "iphone-safari", "Chrome on a phone and a computer covers the owner area");
  const phone = testInfo.project.name !== "desktop-chrome";
  await signedInAdmin(page);
  await page.goto("/admin/requests");
  const menu = page.getByRole("navigation", { name: "Owner area" });
  for (const name of ["To do", "Dashboard", "Families", "Booking", "Website"]) await expect(menu.getByRole("link", { name, exact: true })).toBeVisible();
  if (phone) {
    // the bar sits at the bottom of the screen, and Families is the open place
    const box = await menu.boundingBox();
    expect(box!.y + box!.height).toBeGreaterThan(page.viewportSize()!.height - 2);
    await expect(menu.getByRole("link", { name: "Families" })).toHaveAttribute("aria-current", "page");
    const tabs = page.getByRole("navigation", { name: "Families" }).getByRole("link");
    await expect(tabs).toHaveText(["Requests", "Leads", "Galleries", "Shoots"]);
    await expect(tabs.first()).toHaveAttribute("aria-current", "page");
  } else {
    await expect(menu.getByRole("link", { name: "Requests" })).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("link", { name: "Leads" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Availability" })).toHaveCount(0);
  }
  await menu.getByRole("link", { name: "Booking" }).click();
  await expect(page).toHaveURL(/\/admin\/pricing$/);
  await expect(page.getByRole("heading", { name: "Pricing & Promotions", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Owner area" }).getByRole("link", { name: phone ? "Booking" : "Pricing & Promotions" })).toHaveAttribute("aria-current", "page");
});
