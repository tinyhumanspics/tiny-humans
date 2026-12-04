import { expect, test, type Page } from "@playwright/test";
import type { Lead, LeadList } from "@/lib/leads/types";
import type { ClientFolderChoice, ClientGalleryView } from "@/lib/gallery/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

// Client gallery, session 1 (brief 09): the Settings switch and the family's OneDrive folder on their card.
const lead: Lead = { ...noDepositLead, after: { ...noDepositLead.after!, started: true, ended: true } };
const list: LeadList = { leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } };
const made = (enabled: boolean, count = 36): ClientGalleryView => ({
  enabled,
  connected: true,
  folder: { state: "made", name: "Baby Mateo", webUrl: "https://onedrive.example/Baby%20Mateo", peek: { webUrl: "https://onedrive.example/Baby%20Mateo/Sneak%20peek", count }, error: null },
});

async function openCard(page: Page, view: ClientGalleryView) {
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: list }));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view } }));
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
}

test("the card shows the family's OneDrive folder made at booking; switch off = no gallery boxes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await openCard(page, made(false));
  await expect(page.getByText("✓ Made when the booking was confirmed")).toBeVisible();
  await expect(page.getByText("OneDrive › Tiny Humans/Clients/Baby Mateo")).toBeVisible();
  await expect(page.getByRole("list", { name: "Folders inside Baby Mateo" })).toContainText("Sneak peek");
  await expect(page.getByRole("link", { name: "Open in OneDrive" })).toHaveAttribute("href", "https://onedrive.example/Baby%20Mateo");
  await expect(page.getByText("1 · Sneak peek")).toHaveCount(0);
  // today's Pixieset fields stay while the switch is off
  await expect(page.getByLabel("Pixieset sneak peek link")).toBeVisible();
});

test("switch on: the sneak peek folder, its photo count, and Change folder links Baby David's folder", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const folders: ClientFolderChoice[] = [{ id: "A1", name: "Baby Ana" }, { id: "D1", name: "Baby David" }];
  const linked: ClientGalleryView = { ...made(true), folder: { ...made(true).folder, state: "linked", name: "Baby David", peek: { webUrl: null, count: 1 } } };
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/folders", (route) => route.fulfill({ json: { folders } }));
  await page.route("**/api/admin/client-gallery", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { view: linked } });
  });
  await openCard(page, made(true));
  await expect(page.getByText("1 · Sneak peek")).toBeVisible();
  await expect(page.getByText("Folder: Clients/Baby Mateo/Sneak peek")).toBeVisible();
  await expect(page.getByText("36 photos found")).toBeVisible();
  await page.getByRole("button", { name: "Change folder" }).click();
  const picker = page.getByRole("radiogroup", { name: "Their folder in Tiny Humans/Clients" });
  await expect(picker.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Use this folder" })).toBeDisabled();
  await picker.getByLabel("Baby David").check();
  await page.getByRole("button", { name: "Use this folder" }).click();
  await expect(page.getByRole("status")).toHaveText("Folder linked. Sneak peek and Finished pictures are inside it.");
  await expect(page.getByText("✓ Linked to a folder in OneDrive")).toBeVisible();
  await expect(page.getByText("1 photo found")).toBeVisible();
  expect(sent).toEqual([{ reference: lead.reference, action: "link", folderId: "D1" }]);
});

test("a folder OneDrive refused: the reason and Make it now", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const failed: ClientGalleryView = { enabled: false, connected: true, folder: { state: "failed", name: null, webUrl: null, peek: null, error: "The website isn't allowed into OneDrive (Entra: Files.ReadWrite.All + Grant admin consent)." } };
  let calls = 0;
  await page.route("**/api/admin/client-gallery", (route) => {
    calls++;
    return calls === 1 ? route.fulfill({ status: 502, json: { error: "Couldn't reach OneDrive." } }) : route.fulfill({ json: { view: made(false, 0) } });
  });
  await openCard(page, failed);
  await expect(page.getByText("Folder not made yet.")).toBeVisible();
  await expect(page.getByText("Files.ReadWrite.All", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Make it now" }).click();
  // (Next's route announcer is an empty alert too)
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't reach OneDrive." })).toBeVisible();
  await page.getByRole("button", { name: "Make it now" }).click();
  await expect(page.getByRole("status")).toHaveText("Folder made, with Sneak peek and Finished pictures inside.");
  await expect(page.getByText("✓ Made when the booking was confirmed")).toBeVisible();
});

test("Settings: the Client gallery switch is off until the owner turns it on", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await signedInAdmin(page);
  await page.route("**/api/admin/spanish", (route) => route.fulfill({ json: { enabled: false, published: false, issues: [] } }));
  let enabled = false;
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/settings", (route) => {
    if (route.request().method() === "PUT") {
      sent.push(route.request().postDataJSON());
      enabled = (route.request().postDataJSON() as { enabled: boolean }).enabled;
    }
    return route.fulfill({ json: { enabled, databaseConfigured: true } });
  });
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Client gallery" })).toBeVisible();
  await expect(page.getByText("Families get Pixieset links, as today.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Turn the client gallery on" }).click();
  await expect(page.getByText("Client gallery is on.")).toBeVisible();
  await page.getByRole("button", { name: "Turn the client gallery off" }).click();
  await expect(page.getByText("Client gallery is off. Pixieset works as before.")).toBeVisible();
  expect(sent).toEqual([{ enabled: true }, { enabled: false }]);
});
