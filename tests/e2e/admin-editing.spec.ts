import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { PersonSummary } from "@/lib/admin/people-client";
import type { Lead, LeadList } from "@/lib/leads/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

// Who edits a family's photos (owner, Dec 18): he gives a family to someone he added; they see it under To edit.
const ownerOnly = (testInfo: TestInfo) => test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
const sam: PersonSummary = { id: "0b9f6c1e-7a2d-4c3b-9e8f-112233445566", name: "Sam Editor", email: "sam@example.com", state: "active", linkExpiresAt: null, lastSignInAt: "2026-12-18T15:00:00.000Z", createdAt: "2026-12-18T14:00:00.000Z" };
const lead = (editor: Lead["editor"] = null): Lead => ({ ...noDepositLead, sessionDate: new Date().toISOString().slice(0, 10), editor });
const listOf = (leads: Lead[], editing = 0): LeadList => ({
  leads,
  counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0, editing },
  total: leads.length,
  money: { unpaidCount: 0 },
});

async function quiet(page: Page) {
  await page.route("**/api/admin/due-dates", (route) => route.fulfill({ json: { reservations: [] } }));
}

test("the owner gives a family's photos to someone he added: they get an email; the card says who", async ({ page }, testInfo) => {
  ownerOnly(testInfo);
  await signedInAdmin(page);
  await quiet(page);
  let editor: Lead["editor"] = null;
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf([lead(editor)], editor ? 1 : 0) }));
  await page.route("**/api/admin/people", (route) => route.fulfill({ json: { ready: true, people: [sam] } }));
  const posted: unknown[] = [];
  await page.route("**/api/admin/leads/editor", (route) => {
    const body = route.request().postDataJSON() as { reference: string; personId: string | null };
    posted.push(body);
    editor = body.personId ? { id: sam.id, name: sam.name } : null;
    return route.fulfill({ json: { lead: lead(editor), emailed: Boolean(body.personId) } });
  });

  await page.goto(`/admin/leads?lead=${noDepositLead.reference}&tab=confirmed`);
  await page.getByRole("tab", { name: /^Booking/ }).click();
  const who = page.getByLabel("Who edits their photos");
  await expect(who).toHaveValue("");
  await expect(who.locator("option")).toHaveText(["You", "Sam Editor"]);
  await who.selectOption({ label: "Sam Editor" });
  await expect(page.getByRole("status").filter({ hasText: "Sam edits their photos: they got an email and see them under To edit." })).toBeVisible();
  expect(posted).toEqual([{ reference: noDepositLead.reference, personId: sam.id }]);
  await expect(page.getByText("Editing: Sam", { exact: true })).toBeVisible();
  await expect(who).toHaveValue(sam.id);

  // back to him
  await who.selectOption({ label: "You" });
  await expect(page.getByRole("status").filter({ hasText: "You edit their photos." })).toBeVisible();
  expect(posted.at(-1)).toEqual({ reference: noDepositLead.reference, personId: null });
  await expect(page.getByText("Editing: Sam", { exact: true })).toHaveCount(0);
});

test("with nobody added yet, the card points to Settings → People", async ({ page }, testInfo) => {
  ownerOnly(testInfo);
  await signedInAdmin(page);
  await quiet(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: listOf([lead()]) }));
  await page.route("**/api/admin/people", (route) => route.fulfill({ json: { ready: true, people: [] } }));
  await page.goto(`/admin/leads?lead=${noDepositLead.reference}&tab=confirmed`);
  await page.getByRole("tab", { name: /^Booking/ }).click();
  await expect(page.getByText("Who edits their photos: you. To give them to someone, add them in Settings → People.")).toBeVisible();
  await expect(page.getByLabel("Who edits their photos")).toHaveCount(0);
});

test("someone the owner added opens on To edit: their families, marked theirs, without choosing who edits", async ({ page }, testInfo) => {
  ownerOnly(testInfo);
  await signedInAdmin(page);
  await quiet(page);
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { authenticated: true, person: { name: "Sam Editor", email: "sam@example.com" }, authConfigured: true, storageConfigured: true } }));
  const asked: (string | null)[] = [];
  await page.route("**/api/admin/leads?*", (route) => {
    asked.push(new URL(route.request().url()).searchParams.get("status"));
    return route.fulfill({ json: listOf([lead({ id: sam.id, name: sam.name, mine: true })], 1) });
  });
  const people: string[] = [];
  await page.route("**/api/admin/people", (route) => (people.push(route.request().method()), route.fulfill({ status: 403, json: { error: "This part is for the owner." } })));

  await page.goto("/admin/leads");
  await expect(page.getByRole("button", { name: "To edit (1)" })).toHaveAttribute("aria-pressed", "true");
  expect(asked[0]).toBe("editing");
  await expect(page.getByText("Families Adrian gave you to edit, the oldest session first. Open one for their picks.")).toBeVisible();
  await expect(page.getByText("Yours to edit", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "View details" }).click();
  await expect(page.getByText("Yours to edit", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /^Booking/ }).click();
  await expect(page.getByRole("tabpanel", { name: "Booking" })).toBeVisible();
  await expect(page.getByLabel("Who edits their photos")).toHaveCount(0);
  expect(people).toEqual([]);
});
