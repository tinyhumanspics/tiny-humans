import { expect, test } from "@playwright/test";
import { devBundles as bundles } from "@/lib/pricing/dev-bundles";
import type { LeadList } from "@/lib/leads/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

test("turning deposits off is clearly unsaved until the owner saves it", async ({ page }, testInfo) => {
  await signedInAdmin(page);
  await page.route("**/api/admin/pricing", (route) => route.fulfill({ json: { bundles, codes: [], databaseConfigured: true } }));

  let enabled = true;
  await page.route("**/api/admin/deposit", async (route) => {
    if (route.request().method() === "PUT") enabled = Boolean(route.request().postDataJSON().enabled);
    await route.fulfill({
      json: {
        settings: { enabled, amounts: Object.fromEntries(bundles.map((bundle) => [bundle.id, 5000])) },
        stripeReady: true,
        databaseConfigured: true,
      },
    });
  });

  await page.goto("/admin/pricing");
  const toggle = page.getByRole("checkbox", { name: "Require a deposit for new bookings" });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect(page.getByText(/This switch has not been saved yet/)).toBeVisible();
  await page.getByRole("button", { name: "Save deposit settings" }).click();

  await expect(page.getByText("Deposits off and saved: new bookings are confirmed immediately")).toBeVisible();
  await expect(page.getByText("Deposits are off and saved: new bookings show Confirmed")).toBeVisible();
  expect(enabled).toBe(false);
  if (process.env.CAPTURE_APPROVAL === "1") await page.screenshot({ path: testInfo.outputPath("pricing-deposits-off.png"), fullPage: true });
});


test("a deposits-off lead is confirmed and keeps its permanent payment and email tools", async ({ page }, testInfo) => {
  await signedInAdmin(page);
  const list: LeadList = {
    leads: [noDepositLead],
    counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 },
    total: 1,
    money: { unpaidCount: 0 },
  };
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: list }));

  await page.goto("/admin/leads");
  await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(page.getByText("Waiting for deposit", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "View details" }).click();

  await page.getByRole("tab", { name: /^Payment/ }).click();
  await expect(page.getByText("Not required for this booking ($0 paid today)")).toBeVisible();
  await expect(page.getByText(/Created automatically when the booking was confirmed.*never expires/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Email the link" })).toBeVisible();
  await page.getByRole("tab", { name: /^Gallery & review/ }).click();
  await expect(page.getByRole("button", { name: "Send sneak peek" })).toBeVisible();
  await expect(page.getByText(/held until/)).toHaveCount(0);
  if (process.env.CAPTURE_APPROVAL === "1") await page.screenshot({ path: testInfo.outputPath("lead-without-deposit.png"), fullPage: true });
});
