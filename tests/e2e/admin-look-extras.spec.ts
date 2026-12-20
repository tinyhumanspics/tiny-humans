import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Lead, LeadList } from "@/lib/leads/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

/**
 * Looks & extras under the pay link (owner, Dec 15): the family's props as the same drawings (yellow = chosen), an
 * extra look past the included one ($75 with 5 photos), photos added one at a time at the gallery's price; every
 * change asks first and says what the pay link charges after. API faked.
 */
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const base: Lead = {
  ...noDepositLead,
  bundleId: "our-little-story",
  bundleName: "Our Little Story",
  propsAllowed: 1,
  backdrops: { picks: [], props: ["nest"], source: "family", at: "2026-10-09T16:00:00.000Z" },
  lookExtras: { offer: { priceCents: 7500, photos: 5, max: 2 }, choices: ["nest", "swing", "bed"], looks: 0, looksCents: 0, photos: 0, photoCents: 1000, candid: null },
  after: { ...noDepositLead.after!, payment: { ...noDepositLead.after!.payment, amountCents: 45000, next: { kind: "balance", amountCents: 45000 } } },
};
const listOf = (lead: Lead): LeadList => ({ leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } });

test("the owner adds an extra look and photos for a family, each after a confirm", async ({ page }) => {
  await signedInAdmin(page);
  let lead = base;
  const sent: unknown[] = [];
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf(lead) }));
  await page.route("**/api/admin/leads/look-extras", async (route) => {
    const body = route.request().postDataJSON() as { reference: string; props?: string[]; photos?: number };
    sent.push(body);
    const x = lead.lookExtras!;
    const looks = body.props ? Math.max(0, body.props.length - 1) : x.looks;
    const photos = body.photos ?? x.photos;
    const extra = looks * 7500 + photos * 1000;
    lead = {
      ...lead,
      backdrops: { ...lead.backdrops!, props: body.props ?? lead.backdrops!.props },
      lookExtras: { ...x, looks, looksCents: looks * 7500, photos },
      after: { ...lead.after!, payment: { ...lead.after!.payment, amountCents: 45000 + extra, next: { kind: "balance", amountCents: 45000 + extra } } },
    };
    await route.fulfill({ json: { lead } });
  });

  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: /^Extras/ }).click();
  await expect(page.getByText("Looks & extras")).toBeVisible();
  const props = page.getByRole("group", { name: "Their props" });
  await expect(props.getByRole("button", { name: /Little Nest/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Cozy Wrap, then 1 prop included. Each extra look is $75 with 5 more photos. Tap a drawing to change it.")).toBeVisible();

  // first tap, then "are you sure": Cancel changes nothing
  await props.getByRole("button", { name: /Swing Time/ }).click();
  const ask = page.getByRole("alertdialog", { name: "Add Swing Time as an extra look?" });
  await expect(ask).toContainText("Their pay link goes from $450 to $525. Their photos: +5.");
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(sent).toEqual([]);

  await props.getByRole("button", { name: /Swing Time/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Yes, I'm sure" }).click();
  await expect(page.getByText("Saved. Their pay link charges the new amount.")).toBeVisible();
  await expect(props.getByRole("button", { name: /Swing Time/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Chosen: Little Nest (basket) and Swing Time (swing). 1 extra look on the pay link: $75.")).toBeVisible();

  // photos one at a time, then Save → confirm
  await page.getByRole("button", { name: "One photo more" }).click();
  await page.getByRole("button", { name: "One photo more" }).click();
  await expect(page.getByText("$10 each (Pricing → Photo extras). 2 × $10 = $20.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const photos = page.getByRole("alertdialog", { name: "Add 2 extra photos?" });
  await expect(photos).toContainText("Their pay link goes from $525 to $545.");
  await photos.getByRole("button", { name: "Yes, I'm sure" }).click();
  await expect(page.getByText("Saved. Their pay link charges the new amount.")).toBeVisible();
  expect(sent).toEqual([
    { reference: base.reference, props: ["nest", "swing"] },
    { reference: base.reference, photos: 2 },
  ]);
});

test("candid photos (owner, Dec 16): added and taken off after a confirm; the session gets 45 min longer, in the calendar too", async ({ page }) => {
  await signedInAdmin(page);
  let lead: Lead = { ...base, lookExtras: { ...base.lookExtras!, candid: { on: false, priceCents: 19900, photos: 10, minutes: 45 } } };
  const sent: unknown[] = [];
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf(lead) }));
  await page.route("**/api/admin/leads/candid", async (route) => {
    const body = route.request().postDataJSON() as { reference: string; on: boolean };
    sent.push(body);
    const amount = 45000 + (body.on ? 19900 : 0);
    lead = {
      ...lead,
      end: body.on ? "11:45" : "11:00",
      lookExtras: { ...lead.lookExtras!, candid: { ...lead.lookExtras!.candid!, on: body.on } },
      after: { ...lead.after!, payment: { ...lead.after!.payment, amountCents: amount, next: { kind: "balance", amountCents: amount } } },
    };
    await route.fulfill({ json: { lead } });
  });

  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: /^Extras/ }).click();
  await expect(page.getByText("$199 for 10 candid photos and a tiny movie, 45 min longer. Your calendar event gets longer too.")).toBeVisible();
  await page.getByRole("button", { name: "Add candid photos" }).click();
  const ask = page.getByRole("alertdialog", { name: "Add candid photos?" });
  await expect(ask).toContainText("Their pay link goes from $450 to $649. Their photos: +10. Their session: 10:00 am to 11:00 am → 10:00 am to 11:45 am, in your calendar too. No email goes to them, so text them the new time.");
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await ask.getByRole("button", { name: "Yes, I'm sure" }).click();
  await expect(page.getByText("Saved. Their session is now 10:00 am to 11:45 am, in your calendar too.")).toBeVisible();
  await expect(page.getByText("Candid photos ✓")).toBeVisible();
  await expect(page.getByText("On their booking: 10:00 am to 11:45 am.", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Take off candid photos" }).click();
  const off = page.getByRole("alertdialog", { name: "Take off candid photos?" });
  await expect(off).toContainText("Their pay link goes from $649 to $450. Their photos: −10. Their session: 10:00 am to 11:45 am → 10:00 am to 11:00 am, in your calendar too.");
  await off.getByRole("button", { name: "Yes, I'm sure" }).click();
  await expect(page.getByRole("button", { name: "Add candid photos" })).toBeVisible();
  expect(sent).toEqual([
    { reference: base.reference, on: true },
    { reference: base.reference, on: false },
  ]);
});

test("paid in full, then an extra look: the same link charges just the extra", async ({ page }) => {
  await signedInAdmin(page);
  const paid: Lead = {
    ...base,
    backdrops: { ...base.backdrops!, props: ["nest", "swing"] },
    lookExtras: { ...base.lookExtras!, looks: 1, looksCents: 7500 },
    after: { ...base.after!, payment: { ...base.after!.payment, amountCents: 52500, next: { kind: "balance", amountCents: 52500 }, status: "paid", paidAt: "2026-11-10T20:00:00.000Z", extrasOwedCents: 7500 } },
  };
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf(paid) }));
  await page.goto("/admin/leads");
  await expect(page.getByText("Extras $75 not paid")).toBeVisible();
  await page.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: /^Payment/ }).click();
  await expect(page.getByText(/Paid \$450 on .*\. \$75 for extras added after is not paid yet\./)).toBeVisible();
  await expect(page.getByText("They paid in full before the extras were added. The same link now charges just the $75 for the extras.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Email the link" })).toBeVisible();
});

test("Tiny Life at Home: the four looks, Cozy Wrap too, each one an extra look", async ({ page }) => {
  await signedInAdmin(page);
  let lead: Lead = {
    ...base,
    bundleId: "tiny-life-at-home",
    bundleName: "Tiny Life at Home",
    propsAllowed: 0,
    backdrops: undefined,
    lookExtras: { ...base.lookExtras!, offer: { priceCents: 7500, photos: 5, max: 4 }, choices: ["wrap", "nest", "swing", "bed"] },
  };
  const sent: unknown[] = [];
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf(lead) }));
  await page.route("**/api/admin/leads/look-extras", async (route) => {
    const body = route.request().postDataJSON() as { reference: string; props: string[] };
    sent.push(body);
    const looks = body.props.length;
    lead = {
      ...lead,
      backdrops: { picks: [], props: body.props, source: "family", at: "2026-10-09T16:00:00.000Z" },
      lookExtras: { ...lead.lookExtras!, looks, looksCents: looks * 7500 },
      after: { ...lead.after!, payment: { ...lead.after!.payment, amountCents: 45000 + looks * 7500, next: { kind: "balance", amountCents: 45000 + looks * 7500 } } },
    };
    await route.fulfill({ json: { lead } });
  });
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: /^Extras/ }).click();
  await expect(page.getByText("No posed looks included. Add any of these as a look. Each extra look is $75 with 5 more photos. Tap a drawing to change it.")).toBeVisible();
  const looks = page.getByRole("group", { name: "Their looks" });
  await expect(looks.getByRole("button")).toHaveCount(4);
  for (const name of ["Cozy Wrap", "Little Nest", "Swing Time", "Dreamland"]) await expect(looks.getByRole("button", { name: new RegExp(name) })).toHaveAttribute("aria-pressed", "false");

  await looks.getByRole("button", { name: /Cozy Wrap/ }).click();
  const ask = page.getByRole("alertdialog", { name: "Add Cozy Wrap as an extra look?" });
  await expect(ask).toContainText("Their pay link goes from $450 to $525. Their photos: +5.");
  await ask.getByRole("button", { name: "Yes, I'm sure" }).click();
  await expect(page.getByText("Chosen: Cozy Wrap (swaddle). 1 extra look on the pay link: $75.")).toBeVisible();
  await looks.getByRole("button", { name: /Dreamland/ }).click();
  await page.getByRole("alertdialog", { name: "Add Dreamland as an extra look?" }).getByRole("button", { name: "Yes, I'm sure" }).click();
  await expect(page.getByText("Chosen: Cozy Wrap (swaddle) and Dreamland (tiny bed). 2 extra looks on the pay link: $150.")).toBeVisible();
  expect(sent).toEqual([
    { reference: base.reference, props: ["wrap"] },
    { reference: base.reference, props: ["wrap", "bed"] },
  ]);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
});
