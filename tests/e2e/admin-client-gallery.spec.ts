import { expect, test, type Page } from "@playwright/test";
import type { Lead, LeadList } from "@/lib/leads/types";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView } from "@/lib/gallery/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

// Client gallery, session 1 (brief 09): the Settings switch and the family's OneDrive folder on their card.
const lead: Lead = { ...noDepositLead, after: { ...noDepositLead.after!, started: true, ended: true } };
const list: LeadList = { leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } };
const gallery = (over: Partial<AdminGalleryView> = {}): AdminGalleryView => ({
  stage: "new",
  limit: { owner: null, bundle: 20, extras: 0, total: 20, full: false },
  watermark: true,
  sneakPeekSentAt: null,
  picksSentAt: null,
  picks: [],
  picksFolder: null,
  ...over,
});
const made = (enabled: boolean, count = 36, g: AdminGalleryView | null = gallery()): ClientGalleryView => ({
  enabled,
  connected: true,
  folder: { state: "made", name: "Baby Mateo", webUrl: "https://onedrive.example/Baby%20Mateo", peek: { webUrl: "https://onedrive.example/Baby%20Mateo/Sneak%20peek", count }, error: null },
  gallery: g,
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
  const failed: ClientGalleryView = { enabled: false, connected: true, gallery: null, folder: { state: "failed", name: null, webUrl: null, peek: null, error: "The website isn't allowed into OneDrive (Entra: Files.ReadWrite.All + Grant admin consent)." } };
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

test("switch on: the number they can choose, then Email the sneak peek replaces the Pixieset box", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const sent: unknown[] = [];
  const after = { ...lead.after!, sessionDone: { status: "sent" as const, at: "2026-12-03T17:00:00.000Z", error: null } };
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string; value?: number };
    sent.push(body);
    if (body.action === "limit") return route.fulfill({ json: { view: made(true, 36, gallery({ limit: { owner: 25, bundle: 20, extras: 0, total: 25, full: false } })), lead } });
    return route.fulfill({ json: { view: made(true, 36, gallery({ stage: "peek", sneakPeekSentAt: "2026-12-03T17:00:00.000Z", limit: { owner: 25, bundle: 20, extras: 0, total: 25, full: false } })), lead: { ...lead, after, gallery: { stage: "peek" as const, picksAt: null } } } });
  });
  await openCard(page, made(true));
  // after a send, /admin reloads the list: the fake server answers like the real one
  const sentLead: Lead = { ...lead, after, gallery: { stage: "peek", picksAt: null } };
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: sent.length >= 2 ? { ...list, leads: [sentLead] } : list }));
  await expect(page.getByLabel("Pixieset sneak peek link")).toHaveCount(0);
  await expect(page.getByText("Their bundle's 20.", { exact: false })).toBeVisible();
  await page.getByLabel("Photos they can choose").fill("25");
  await expect(page.getByRole("button", { name: "Email the sneak peek" })).toBeDisabled();
  await page.getByRole("button", { name: "Save the number" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved: they can choose 25.");
  await expect(page.getByText("choose your 25 favorites", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Email the sneak peek" }).click();
  await expect(page.getByText("✓ Sneak peek emailed Dec 3, 2026.")).toBeVisible();
  await expect(page.getByText("Sneak peek sent").first()).toBeVisible();
  await expect(page.locator("dt", { hasText: "Sneak peek email" }).locator("+ dd")).toHaveText(/^Sent /);
  expect(sent).toEqual([{ reference: lead.reference, action: "limit", value: 25 }, { reference: lead.reference, action: "sneak-peek" }]);
});

test("their picks: thumbnails, copied into Their picks, Copy again and Unlock picks", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `IMG_000${n}.jpg`, sent: true }));
  const editing = gallery({ stage: "editing", picksSentAt: "2026-12-04T15:00:00.000Z", picks, limit: { owner: null, bundle: 3, extras: 0, total: 3, full: false }, picksFolder: { webUrl: "https://onedrive.example/picks", count: 2 } });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string };
    sent.push(body.action);
    const g = body.action === "copy" ? { ...editing, picksFolder: { webUrl: "https://onedrive.example/picks", count: 3 } } : gallery({ stage: "peek", picks: picks.map((p) => ({ ...p, sent: false })), limit: editing.limit, picksFolder: { webUrl: "https://onedrive.example/picks", count: 3 } });
    return route.fulfill({ json: { view: made(true, 36, g), lead } });
  });
  await openCard(page, made(true, 36, editing));
  await expect(page.getByText("3 of 3 chosen, sent Dec 4, 2026")).toBeVisible();
  await expect(page.getByRole("img", { name: "IMG_0001.jpg" })).toBeVisible();
  await expect(page.getByText("2 of 3 copied into OneDrive", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Their picks" })).toHaveAttribute("href", "https://onedrive.example/picks");
  await page.getByRole("button", { name: "Copy again" }).click();
  await expect(page.getByText("✓ Copied into OneDrive › Clients/Baby Mateo/Their picks")).toBeVisible();
  await page.getByRole("button", { name: "Unlock picks" }).click();
  await expect(page.getByRole("status")).toHaveText("Picks unlocked. They can change them and send again.");
  await expect(page.getByRole("button", { name: "Unlock picks" })).toBeDisabled();
  expect(sent).toEqual(["copy", "unlock"]);
});
