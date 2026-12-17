import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { DueReservationRow } from "@/lib/due-date/types";
import type { Lead, LeadDeposit, LeadList } from "@/lib/leads/types";
import { addDaysKey, todayInZone } from "@/lib/booking/timezone";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

/**
 * /admin → Leads (owner, Dec 13): Not paid shows only the families whose time is held; a hold that ran out is under
 * Cancelled with "Hold again"; a "Not born yet" family missing the deposit is under Due dates. APIs faked.
 */

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const soon = addDaysKey(todayInZone("America/New_York"), 12);

const deposit = (over: Partial<LeadDeposit>): LeadDeposit => ({
  amountCents: 5000,
  status: "pending",
  paidAt: null,
  refundedAt: null,
  refundError: null,
  holdUntil: null,
  late: false,
  abandonedEmail: null,
  link: null,
  linkEmail: null,
  reminders: 0,
  ...over,
});

const HELD: Lead = { ...noDepositLead, reference: "TH-20261111-HELD", parentName: "Ana Held", email: "ana@example.com", status: "pending", sessionDate: soon, deposit: deposit({ holdUntil: "2026-11-11T17:30:00.000Z", link: "http://localhost/deposit" }) };
const REMINDED: Lead = { ...HELD, reference: "TH-20261111-SENT", parentName: "Eva Reminded", email: "eva@example.com", deposit: deposit({ holdUntil: "2026-11-11T18:30:00.000Z", link: "http://localhost/deposit2", linkEmail: { status: "sent", at: "2026-11-10T20:05:00.000Z", error: null }, reminders: 1 }) };
const RELEASED: Lead = { ...noDepositLead, reference: "TH-20261110-GONE", parentName: "Bea Released", email: "bea@example.com", status: "cancelled", sessionDate: soon, deposit: deposit({ status: "expired" }) };
const HELD_AGAIN: Lead = { ...RELEASED, status: "pending", deposit: deposit({ holdUntil: "2026-11-11T19:00:00.000Z", link: "http://localhost/deposit3" }) };
const DUE: DueReservationRow = {
  id: "7a1e2f30-1111-4222-8333-944455556666",
  reference: "TH-D-20261109-7Q2K",
  status: "expired",
  depositStatus: "expired",
  depositCents: 5000,
  depositMissing: { reminders: null },
  bundleId: "our-little-story",
  bundleName: "Our Little Story",
  bundlePriceCents: 34900,
  regularPriceCents: 34900,
  offerLabel: null,
  babyCount: 1,
  dueDate: "2027-01-20",
  parentName: "Camila Reyes",
  email: "camila@example.com",
  phone: "3055550199",
  locale: "en",
  address: "33139",
  zip: "33139",
  notes: null,
  travelFeeCents: 0,
  travelMiles: null,
  createdAt: "2026-11-09T15:00:00.000Z",
  booking: null,
  scheduleUrl: null,
  backdrops: [],
  candid: null,
  discount: null,
};

async function fake(page: Page) {
  const sent = { depositLink: [] as unknown[], due: [] as unknown[] };
  let heldAgain = false;
  await signedInAdmin(page);
  await page.route("**/api/admin/due-dates", (route) => {
    if (route.request().method() === "POST") {
      sent.due.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    const deleted = sent.due.some((b) => (b as { action: string }).action === "delete");
    return route.fulfill({ json: { reservations: deleted ? [] : [DUE], ready: true } });
  });
  await page.route("**/api/admin/leads?*", (route) => {
    const status = new URL(route.request().url()).searchParams.get("status");
    const held = [HELD, REMINDED, ...(heldAgain ? [HELD_AGAIN] : [])];
    const leads = status === "not_paid" ? held : status === "cancelled" && !heldAgain ? [RELEASED] : [];
    return route.fulfill({
      json: {
        leads,
        counts: { all: held.length, pending: held.length, confirmed: 0, rescheduled: 0, cancelled: heldAgain ? 0 : 1, completed: 0, past: 0, not_paid: held.length },
        total: leads.length,
        money: { unpaidCount: 0 },
      } satisfies LeadList,
    });
  });
  await page.route("**/api/admin/leads/deposit-link", (route) => {
    const body = route.request().postDataJSON() as { reference: string };
    sent.depositLink.push(body);
    if (body.reference === RELEASED.reference) heldAgain = true;
    return route.fulfill({ json: { lead: body.reference === HELD.reference ? HELD : body.reference === REMINDED.reference ? REMINDED : HELD_AGAIN } });
  });
  return sent;
}

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
});

test("Not paid shows only the families whose time is held (owner, Dec 13)", async ({ page }) => {
  await fake(page);
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "Not paid (2)" }).click();
  await expect(page.getByText("Families whose time is held while they pay their deposit.", { exact: false })).toBeVisible();
  await expect(page.getByText("Waiting for the $50 deposit: their time is held until Nov 11, 2026, 12:30 PM.")).toBeVisible();
  await expect(page.getByText("Bea Released")).toHaveCount(0);
  await expect(page.getByText("Camila Reyes")).toHaveCount(0);
  // Eva already got one: her card shows the sent pill and "Send again" instead of the first button
  const eva = page.getByRole("listitem").filter({ hasText: "Eva Reminded" });
  await expect(eva.getByRole("status")).toHaveText("✓ Deposit reminder sent");
  await expect(eva.getByText("Sent once · last Nov 10, 2026, 3:05 PM")).toBeVisible();
  await expect(page.getByRole("button", { name: /Email deposit reminder to/ })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
});

test("Email deposit reminder: the button turns into “✓ Deposit reminder sent” (owner, Nov 11), and Send again resends", async ({ page }) => {
  const sent = await fake(page);
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "Not paid (2)" }).click();
  const ana = page.getByRole("listitem").filter({ hasText: "Ana Held" });
  await ana.getByRole("button", { name: "Email deposit reminder to Ana Held" }).click();
  await expect(ana.getByRole("status")).toHaveText("✓ Deposit reminder sent");
  await expect(ana.getByText(/^Sent once · last /)).toBeVisible();
  await expect(ana.getByRole("button", { name: "Email deposit reminder to Ana Held" })).toHaveCount(0);
  expect(sent.depositLink).toEqual([{ reference: HELD.reference, email: true }]);
  // a deliberate second reminder
  await page.getByRole("button", { name: "Send the deposit reminder again to Eva Reminded" }).click();
  await expect.poll(() => sent.depositLink.length).toBe(2);
  expect(sent.depositLink[1]).toEqual({ reference: REMINDED.reference, email: true });
  await page.getByRole("button", { name: "Delete Ana Held" }).click();
  await expect(page.getByRole("alertdialog", { name: "Delete this lead permanently?" })).toBeVisible();
});

test("a hold that ran out is under Cancelled, with Hold again on its card; held again it's back in Not paid (owner, Dec 13)", async ({ page }) => {
  const sent = await fake(page);
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "Cancelled (1)" }).click();
  const bea = page.getByRole("listitem").filter({ hasText: "Bea Released" });
  await expect(bea.getByText("Cancelled · deposit not paid")).toBeVisible();
  await expect(bea.getByRole("button", { name: "Hold again & email link" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await bea.getByRole("button", { name: "Hold again & get link" }).click();
  expect(sent.depositLink).toEqual([{ reference: RELEASED.reference, email: false }]);
  // the family's folder opens with the link to send
  await expect(page.getByText("Bea Released's time is held again. They're back in Not paid.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Text the link" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Deposit payment link" })).toHaveValue("http://localhost/deposit3");
  await page.getByRole("button", { name: "← All leads" }).first().click();
  await expect(page.getByRole("button", { name: "Cancelled (0)" })).toBeVisible();
  await page.getByRole("button", { name: "Not paid (3)" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Bea Released" })).toBeVisible();
});

test("Due dates: a Not born yet family missing the deposit gets the reminder, or Delete after confirming (owner, Nov 11)", async ({ page }) => {
  const sent = await fake(page);
  await page.goto("/admin/leads?view=due");
  const camila = page.getByRole("listitem").filter({ hasText: "Camila Reyes" });
  await camila.getByRole("button", { name: /Camila Reyes/ }).click();
  await expect(camila.getByText("The payment page ran out before they paid.")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await camila.getByRole("button", { name: "Email deposit reminder to Camila Reyes" }).click();
  await expect(camila.getByRole("status")).toHaveText("✓ Deposit reminder sent");
  expect(sent.due).toEqual([{ action: "remind", id: DUE.id }]);
  await camila.getByRole("button", { name: "Delete Camila Reyes" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this reservation permanently?" });
  await dialog.getByRole("button", { name: "Delete Permanently" }).click();
  await expect.poll(() => sent.due.at(-1)).toEqual({ action: "delete", id: DUE.id });
  await expect(camila).toHaveCount(0);
});

test("Due dates: the owner books with candid photos; the open times are the longer session's (owner, Dec 16)", async ({ page }) => {
  await signedInAdmin(page);
  const RESERVED: DueReservationRow = { ...DUE, status: "reserved", depositStatus: "paid", depositMissing: null, candid: { priceCents: 19900, photos: 10, minutes: 45 } };
  const posted: unknown[] = [];
  await page.route("**/api/admin/due-dates", (route) => {
    if (route.request().method() === "POST") {
      posted.push(route.request().postDataJSON());
      return route.fulfill({ json: { reservations: [], ready: true, booked: "TH-20270125-AB12" } });
    }
    return route.fulfill({ json: { reservations: [RESERVED], ready: true } });
  });
  // the candid session is 45 min longer: 1 PM doesn't fit before the next one
  await page.route("**/api/booking/availability?*", (route) => {
    const url = new URL(route.request().url());
    const date = url.searchParams.get("from")!;
    const starts = url.searchParams.get("film") === "1" ? ["10:00"] : ["10:00", "13:00"];
    return route.fulfill({ json: { days: [{ date, slots: starts.map((start) => ({ id: `${date}T${start}`, date, start, end: "", label: start })) }] } });
  });
  await page.goto("/admin/leads?view=due");
  const camila = page.getByRole("listitem").filter({ hasText: "Camila Reyes" });
  await camila.getByRole("button", { name: /Camila Reyes/ }).click();
  await camila.getByRole("button", { name: "Book their session" }).click();
  await camila.getByLabel("Day").fill("2027-01-25");
  await expect(camila.getByRole("button", { name: "1:00 pm" })).toBeVisible();
  await camila.getByLabel("Candid photos too").check();
  await expect(camila.getByText("$199 for 10 candid photos and a tiny movie. The session is 45 min longer, in your calendar too, so the open times change.")).toBeVisible();
  await expect(camila.getByRole("button", { name: "1:00 pm" })).toHaveCount(0);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await camila.getByRole("button", { name: "10:00 am" }).click();
  await camila.getByRole("button", { name: "Book it" }).click();
  await expect.poll(() => posted.at(-1)).toMatchObject({ action: "book", id: DUE.id, date: "2027-01-25", start: "10:00", film: true });
});
