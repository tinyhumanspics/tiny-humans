import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Lead, LeadList } from "@/lib/leads/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

/**
 * A family's backdrops picked for them in Leads (owner, Dec 27: some families text them): the same swatches the family
 * sees, as many as the bundle gets, saved with one button. API faked.
 */
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const base: Lead = { ...noDepositLead, bundleId: "our-little-story", bundleName: "Our Little Story", backdropsAllowed: 2, propsAllowed: 1, backdrops: null };
const listOf = (lead: Lead): LeadList => ({ leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } });

test("the owner picks a family's backdrops, then changes them", async ({ page }) => {
  await signedInAdmin(page);
  let lead = base;
  const sent: unknown[] = [];
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf(lead) }));
  await page.route("**/api/admin/leads/backdrops", async (route) => {
    const body = route.request().postDataJSON() as { reference: string; picks: string[] };
    sent.push(body);
    lead = { ...lead, backdrops: { picks: body.picks, props: [], source: "admin", at: "2026-12-27T16:00:00.000Z" } };
    await route.fulfill({ json: { lead } });
  });

  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  const box = page.getByRole("group", { name: "Backdrops", exact: true });
  await expect(box).toContainText("Not chosen yet (they get 2). If they text it to you, pick it here.");
  await box.getByRole("button", { name: "Choose backdrops" }).click();
  await expect(box).toContainText("Tap up to 2, one per look. Nothing is sent to them.");
  const save = box.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  const swatches = box.getByRole("group", { name: "Pick for them" });
  await swatches.getByRole("button", { name: "Pink" }).click();
  await swatches.getByRole("button", { name: "White" }).click();
  // a third tap swaps out the first one: never more than the bundle gets
  await swatches.getByRole("button", { name: "Burgundy" }).click();
  await expect(swatches.locator('[aria-pressed="true"]')).toHaveCount(2);
  await expect(swatches.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "false");
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await save.click();
  await expect(box.getByRole("status")).toHaveText("Saved. It's in your calendar and their shoot folder too.");
  await expect(box.getByRole("listitem")).toHaveText(["Burgundy", "White"]);
  await expect(box).toContainText("Picked for them Dec 27");

  // Cancel keeps what was saved
  await box.getByRole("button", { name: "Change" }).click();
  await swatches.getByRole("button", { name: "White" }).click();
  await box.getByRole("button", { name: "Cancel" }).click();
  await expect(box.getByRole("listitem")).toHaveCount(2);
  expect(sent).toEqual([{ reference: base.reference, picks: ["white", "burgundy"] }]);
});

test("a family's own picks show as theirs; no picking for a bundle without backdrops or a cancelled booking", async ({ page }) => {
  await signedInAdmin(page);
  let lead: Lead = { ...base, backdropsAllowed: 1, backdrops: { picks: ["blueAura"], props: [], source: "family", at: "2026-12-20T16:00:00.000Z" } };
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf(lead) }));
  const open = async () => {
    await page.goto("/admin/leads");
    await page.getByRole("button", { name: "View details" }).click();
    await expect(page.getByRole("tabpanel", { name: "Info" })).toBeVisible();
  };
  await open();
  const box = page.getByRole("group", { name: "Backdrop", exact: true });
  await expect(box).toContainText("Picked by the family Dec 20");
  await expect(box.getByRole("button", { name: "Change" })).toBeVisible();

  lead = { ...lead, status: "cancelled" };
  await open();
  await expect(box).toBeVisible();
  await expect(box.getByRole("button")).toHaveCount(0);

  lead = { ...base, backdropsAllowed: 0, backdrops: null };
  await open();
  await expect(page.getByRole("button", { name: /Choose backdrop/ })).toHaveCount(0);
});
