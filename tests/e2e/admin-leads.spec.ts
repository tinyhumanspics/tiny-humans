import { expect, test } from "@playwright/test";
import { defaultSettings } from "@/lib/settings/defaults";
import type { Lead, LeadList } from "@/lib/leads/types";

const list = (all: number): LeadList => ({
  leads: [],
  counts: { all, pending: 0, confirmed: 0, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 },
  total: 0,
  money: { unpaidCount: 0 },
});

test("Leads opens on Confirmed (owner, Nov 20); a quick filter change keeps the newest leads list", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await page.route("**/api/admin/session", (route) =>
    route.fulfill({ json: { authenticated: true, authConfigured: true, storageConfigured: true } }),
  );
  await page.route("**/api/admin/settings", (route) => route.fulfill({ json: defaultSettings }));
  // the first ("Confirmed", where it opens) answer is slow; the owner switches to "All" before it arrives
  const asked: (string | null)[] = [];
  await page.route("**/api/admin/leads?*", async (route) => {
    const status = new URL(route.request().url()).searchParams.get("status");
    asked.push(status);
    if (status === "confirmed") {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return route.fulfill({ json: list(7) });
    }
    return route.fulfill({ json: list(3) });
  });

  await page.goto("/admin/leads");
  await expect(page.getByRole("button", { name: /^Confirmed/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => asked[0]).toBe("confirmed"); // the button is on before the list is asked for
  await page.getByRole("button", { name: /^All/ }).click();
  await expect(page.getByRole("button", { name: "All (3)" })).toBeVisible();
  await page.waitForTimeout(3000); // the old filter's answer arrives and must be ignored
  await expect(page.getByRole("button", { name: "All (3)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "All (3)" })).toHaveAttribute("aria-pressed", "true");
});

test("Completed: tap the pill before the status and the lead moves to Completed (owner, Nov 11)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const { noDepositLead: fixture, signedInAdmin } = await import("./fixtures/admin");
  // dated today: 10 days after its date a session would move back to Past instead of Confirmed (owner, Nov 19)
  const noDepositLead = { ...fixture, sessionDate: new Date().toISOString().slice(0, 10) };
  await signedInAdmin(page);
  let completedAt: string | null = null;
  const posted: unknown[] = [];
  await page.route("**/api/admin/leads?*", (route) => {
    const status = new URL(route.request().url()).searchParams.get("status");
    const lead = { ...noDepositLead, completedAt };
    const done = Boolean(completedAt);
    const leads = status === "completed" ? (done ? [lead] : []) : status === "confirmed" ? (done ? [] : [lead]) : status === "all" ? [lead] : [];
    return route.fulfill({
      json: { leads, counts: { all: 1, pending: 0, confirmed: done ? 0 : 1, rescheduled: 0, cancelled: 0, completed: done ? 1 : 0, past: 0, not_paid: 0 }, total: leads.length, money: { unpaidCount: 0 } } satisfies LeadList,
    });
  });
  await page.route("**/api/admin/leads/complete", (route) => {
    const body = route.request().postDataJSON() as { reference: string; completed: boolean };
    posted.push(body);
    completedAt = body.completed ? "2026-11-11T12:00:00.000Z" : null;
    return route.fulfill({ json: { lead: { ...noDepositLead, completedAt } } });
  });

  await page.goto("/admin/leads");
  await expect(page.getByRole("button", { name: "Completed (0)" })).toBeVisible();
  const pill = page.getByRole("button", { name: `Completed: ${noDepositLead.parentName}` });
  await expect(pill).toHaveAttribute("aria-pressed", "false");
  await pill.click();
  await expect(page.getByText(`${noDepositLead.parentName} moved to Completed.`)).toBeVisible();
  expect(posted).toEqual([{ reference: noDepositLead.reference, completed: true }]);
  await expect(page.getByRole("button", { name: "Completed (1)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmed (0)" })).toBeVisible();

  await page.getByRole("button", { name: "Completed (1)" }).click();
  await expect(page.getByRole("button", { name: `Completed: ${noDepositLead.parentName}` })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: `Completed: ${noDepositLead.parentName}` })).toHaveText("✓ Completed");
  // tapping it again moves it back
  await page.getByRole("button", { name: `Completed: ${noDepositLead.parentName}` }).click();
  await expect(page.getByText(`${noDepositLead.parentName} moved back to Confirmed.`)).toBeVisible();
  expect(posted.at(-1)).toEqual({ reference: noDepositLead.reference, completed: false });
});

test("Confirmed: the next sessions on top, the ones whose date passed under Date passed; a Past section (owner, Nov 19)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const { noDepositLead, signedInAdmin } = await import("./fixtures/admin");
  const { addDaysKey, todayInZone } = await import("@/lib/booking/timezone");
  await signedInAdmin(page);
  const today = todayInZone("America/New_York");
  const next = { ...noDepositLead, reference: "TH-NEXT", parentName: "Next Family", sessionDate: addDaysKey(today, 3) };
  const passed = { ...noDepositLead, reference: "TH-PASSED", parentName: "Passed Family", sessionDate: addDaysKey(today, -2) };
  const old = { ...noDepositLead, reference: "TH-OLD", parentName: "Old Family", sessionDate: addDaysKey(today, -30) };
  const statuses: string[] = [];
  await page.route("**/api/admin/leads?*", (route) => {
    const status = new URL(route.request().url()).searchParams.get("status") ?? "";
    statuses.push(status);
    const leads = status === "confirmed" ? [next, passed] : status === "past" ? [old] : [next, passed, old];
    return route.fulfill({
      json: { leads, counts: { all: 3, pending: 0, confirmed: 2, rescheduled: 0, cancelled: 0, completed: 0, past: 1, not_paid: 0 }, total: leads.length, money: { unpaidCount: 0 } } satisfies LeadList,
    });
  });

  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "Confirmed (2)" }).click();
  const lists = page.locator("ul").filter({ has: page.getByText(/Family/) });
  await expect(lists).toHaveCount(2);
  await expect(lists.first()).toContainText("Next Family");
  await expect(lists.first()).not.toContainText("Passed Family");
  await expect(page.getByRole("heading", { name: "Date passed" })).toBeVisible();
  await expect(lists.last()).toContainText("Passed Family");

  await page.getByRole("button", { name: "Past (1)" }).click();
  await expect(page.getByText(/more than 10 days ago, latest first/)).toBeVisible();
  await expect(page.getByText("Old Family")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Date passed" })).toHaveCount(0);
  expect(statuses).toContain("past");
});

test("each lead lists every email the family got and whether it reached them (owner, Nov 20)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const { noDepositLead, signedInAdmin } = await import("./fixtures/admin");
  await signedInAdmin(page);
  const email = (name: string, more: Partial<Lead["sentEmails"][number]>): Lead["sentEmails"][number] => ({ name, subject: null, to: noDepositLead.email, status: "sent", error: null, at: "2026-11-18T20:05:00.000Z", deliveredAt: null, problem: null, tracked: true, ...more });
  const lead: Lead = {
    ...noDepositLead,
    sentEmails: [
      email("3-day reminder", { subject: "See you Saturday", problem: { kind: "bounced", detail: "Permanent / General", at: "2026-11-18T20:06:00.000Z" } }),
      email("confirmation email", { subject: "You're booked!", deliveredAt: "2026-11-18T20:05:30.000Z" }),
      email("pay link email", { status: "failed", error: "network_error" }),
      email("“we got your request” email", { tracked: false }),
    ],
  };
  await page.route("**/api/admin/leads?*", (route) =>
    route.fulfill({ json: { leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } } satisfies LeadList }),
  );
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: /^Emails/ }).click();
  await expect(page.getByText("Emails sent to No (4)")).toBeVisible();
  const list = page.getByRole("list", { name: "Emails sent to the family" }).getByRole("listitem");
  await expect(list).toHaveCount(4);
  await expect(list.nth(0)).toContainText("3-day reminder");
  await expect(list.nth(0)).toContainText("✗ Bounced: it didn't reach them. Text the family to check their email address. (Permanent / General)");
  await expect(list.nth(0)).toContainText("“See you Saturday”");
  await expect(list.nth(1)).toContainText("Confirmation email");
  await expect(list.nth(1)).toContainText("✓ Delivered");
  await expect(list.nth(2)).toContainText("✗ Not sent");
  await expect(list.nth(2)).toContainText("(network_error). Text the family.");
  await expect(list.nth(3)).toContainText("“We got your request” email");
  await expect(list.nth(3)).toContainText("sent before delivery tracking");
});

test("every family has Delivery problems: a number to tap, then which emails and why (owner, Dec 16)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const { noDepositLead, signedInAdmin } = await import("./fixtures/admin");
  await signedInAdmin(page);
  const sofia: Lead = {
    ...noDepositLead,
    parentName: "Sofia Martinez",
    emailProblems: [
      { kind: "complained", at: "2026-11-25T15:00:00.000Z", email: "3-day reminder", detail: null },
      { kind: "bounced", at: "2026-11-24T20:10:00.000Z", email: "confirmation email", detail: "Mailbox does not exist" },
    ],
  };
  const ana: Lead = { ...noDepositLead, reference: "TH-20261008-ANA", parentName: "Ana Lopez", emailProblems: [] };
  await page.route("**/api/admin/leads?*", (route) =>
    route.fulfill({ json: { leads: [sofia, ana], counts: { all: 2, pending: 0, confirmed: 2, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 2, money: { unpaidCount: 0 } } satisfies LeadList }),
  );
  await page.goto("/admin/leads");
  const cards = page.getByRole("main").getByRole("listitem").filter({ has: page.getByText(/^(Sofia Martinez|Ana Lopez)$/) });
  await expect(cards.filter({ hasText: "Ana Lopez" }).getByText("Delivery problems: none")).toBeVisible();
  const button = cards.filter({ hasText: "Sofia Martinez" }).getByRole("button", { name: "Delivery problems 2" });
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("list", { name: "Delivery problems for Sofia Martinez" })).toHaveCount(0);
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const problems = page.getByRole("list", { name: "Delivery problems for Sofia Martinez" }).getByRole("listitem");
  await expect(problems).toHaveCount(2);
  await expect(problems.nth(0)).toContainText("Marked as spam · 3-day reminder");
  await expect(problems.nth(0)).toContainText("Don't email them again: text instead.");
  await expect(problems.nth(1)).toContainText("Bounced · Confirmation email");
  await expect(problems.nth(1)).toContainText("(Mailbox does not exist). Text the family to check their email address.");
  await expect(cards.filter({ hasText: "Sofia Martinez" }).getByRole("link", { name: "Text Sofia", exact: true })).toHaveAttribute("href", /^sms:/);
  await button.click();
  await expect(page.getByRole("list", { name: "Delivery problems for Sofia Martinez" })).toHaveCount(0);
});

test("View details opens the family's folder: only that lead; Back or ← All leads returns to the list (owner, Nov 29)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome" && testInfo.project.name !== "iphone-safari", "Computer + phone cover the owner area");
  const { noDepositLead, signedInAdmin } = await import("./fixtures/admin");
  await signedInAdmin(page);
  const families = Array.from({ length: 6 }, (_, i): Lead => ({ ...noDepositLead, reference: `TH-2026120${i}-FLDR`, parentName: `Family ${"ABCDEF"[i]}` }));
  await page.route("**/api/admin/leads?*", (route) =>
    route.fulfill({ json: { leads: families, counts: { all: 6, pending: 0, confirmed: 6, rescheduled: 0, cancelled: 0, completed: 0, past: 6, not_paid: 0 }, total: 6, money: { unpaidCount: 0 } } satisfies LeadList }),
  );
  await page.goto("/admin/leads");
  const family = (name: string) => page.getByRole("listitem").filter({ hasText: name });
  await expect(family("Family F")).toBeVisible();

  // open Family E: only its card; no filters, no other families
  await family("Family E").getByRole("button", { name: "View details" }).scrollIntoViewIfNeeded();
  const listY = await page.evaluate(() => window.scrollY);
  await family("Family E").getByRole("button", { name: "View details" }).click();
  await expect(page).toHaveURL(/\/admin\/leads\?lead=TH-20261204-FLDR&tab=confirmed$/);
  await expect(page.getByRole("region", { name: "Family E: lead folder" })).toBeVisible();
  await expect(page.getByText("Family D")).toHaveCount(0);
  await expect(page.getByText("Family F")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Filter leads" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "View details" })).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // its details in tabs (owner, Dec 20)
  await page.getByRole("tab", { name: /^Emails/ }).click();
  await expect(page.getByText("Emails sent to Family", { exact: false })).toBeVisible();
  await page.getByRole("tab", { name: "Booking" }).click();
  await expect(page.getByRole("button", { name: "Delete Lead" })).toBeVisible();

  // the phone's Back closes it
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(family("Family A")).toBeVisible();
  await expect(family("Family F")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete Lead" })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(listY); // back where the owner was

  // "← All leads" too; a reload inside a folder keeps it open, on its tab (here Past)
  await page.getByRole("button", { name: "Past (6)" }).click();
  await family("Family B").getByRole("button", { name: "View details" }).click();
  await expect(page).toHaveURL(/\?lead=TH-20261201-FLDR&tab=past$/);
  await page.reload();
  await expect(page.getByRole("region", { name: "Family B: lead folder" })).toBeVisible();
  await expect(page.getByText("Family A")).toHaveCount(0);
  await page.getByRole("button", { name: "← All leads" }).first().click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(family("Family A")).toBeVisible();
  await expect(page.getByRole("button", { name: "Past (6)" })).toHaveAttribute("aria-pressed", "true");
});

test("View details in tabs (owner, Dec 20): Info first, one tab open at a time, hints on the tabs, arrow keys move", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const { noDepositLead, signedInAdmin } = await import("./fixtures/admin");
  await signedInAdmin(page);
  const lead: Lead = { ...noDepositLead, sentEmails: [{ name: "confirmation email", subject: null, to: noDepositLead.email, status: "sent", error: null, at: "2026-11-18T20:05:00.000Z", deliveredAt: null, problem: null, tracked: true }] };
  await page.route("**/api/admin/leads?*", (route) =>
    route.fulfill({ json: { leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } } satisfies LeadList }),
  );
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  const tabs = page.getByRole("tablist", { name: `${lead.parentName}'s booking` });
  await expect(tabs.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "true");
  await expect(tabs.getByRole("tab", { name: "Emails 1" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Info" }).getByText("Full address")).toBeVisible();
  // the rest waits behind its tab
  await expect(page.getByRole("button", { name: "Delete Lead" })).toHaveCount(0);
  await tabs.getByRole("tab", { name: "Booking" }).click();
  await expect(page.getByRole("button", { name: "Delete Lead" })).toBeVisible();
  await expect(page.getByText("Full address")).toBeHidden();
  // the contact buttons stay on top whatever tab is open
  await expect(page.getByRole("link", { name: `Call ${lead.parentName}` })).toBeVisible();
  await tabs.getByRole("tab", { name: "Booking" }).press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Info" })).toBeFocused();
  await expect(tabs.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "true");
  await tabs.getByRole("tab", { name: "Info" }).press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: /^Payment/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: /^Payment/ }).getByText("Final bundle price")).toBeVisible();
});

test("how many photos they get (owner, Dec 20): on the card's top line and first in Info, with photos bought after the session", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const { noDepositLead, signedInAdmin } = await import("./fixtures/admin");
  await signedInAdmin(page);
  const booked: Lead = { ...noDepositLead, after: { ...noDepositLead.after!, favorites: "20" } };
  const order = { id: "0b8f2a52-6d0e-4a8e-9f3e-2f1c5c0b7a12", creditCents: 0, totalCents: 5200, note: null, createdAt: "2026-11-20T20:00:00.000Z", deliveredAt: null };
  const line = { kind: "extra_photos" as const, quantity: 4, unitCents: 1300, totalCents: 5200, delivery: { amount: 72, unit: "hours" as const } };
  const extras = (status: "open" | "paid"): Lead["extras"] => ({ link: null, orders: [{ ...order, lines: [line], status, paidAt: status === "paid" ? "2026-11-20T20:05:00.000Z" : null }], paidCents: status === "paid" ? 5200 : 0, sessionTotalCents: 14900, sessionPaidCents: 14900 });
  let lead = booked;
  await page.route("**/api/admin/leads?*", (route) =>
    route.fulfill({ json: { leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } } satisfies LeadList }),
  );
  await page.goto("/admin/leads");
  await expect(page.getByText(/^Little Moments · 20 photos · \$149 · /)).toBeVisible();
  await page.getByRole("button", { name: "View details" }).click();
  const info = page.getByRole("tabpanel", { name: "Info" });
  await expect(info.locator("dl > div").first()).toHaveText("Photos20 edited photos");

  // an order they started but didn't pay changes nothing; paid extra photos add up
  lead = { ...booked, extras: extras("open") };
  await page.reload();
  await expect(page.getByText(/^Little Moments · 20 photos · /)).toBeVisible();
  lead = { ...booked, extras: extras("paid") };
  await page.reload();
  await expect(page.getByText(/^Little Moments · 24 photos · /)).toBeVisible();
  await expect(info.getByText("24 edited photos: 20 with their booking + 4 bought after the session")).toBeVisible();
});
