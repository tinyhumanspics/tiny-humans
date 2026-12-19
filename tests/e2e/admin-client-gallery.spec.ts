import { expect, test, type Page } from "@playwright/test";
import type { Lead, LeadList } from "@/lib/leads/types";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView } from "@/lib/gallery/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

// Client gallery, session 1 (brief 09): the Settings switch and the family's OneDrive folder on their card.
const lead: Lead = { ...noDepositLead, after: { ...noDepositLead.after!, started: true, ended: true } };
const list: LeadList = { leads: [lead], counts: { all: 1, pending: 0, confirmed: 1, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 1, money: { unpaidCount: 0 } };
const gallery = (over: Partial<AdminGalleryView> = {}): AdminGalleryView => ({
  stage: "new",
  limit: { owner: null, bundle: 20, extras: 0, total: 20, full: false, fullBought: false },
  fullGallery: false,
  peekDownloads: false,
  finalDownloads: true,
  raw: { bought: false, readyAt: null },
  watermark: true,
  finalWatermark: true,
  finalOnly: false,
  sneakPeekSentAt: null,
  picksSentAt: null,
  secondAsk: null,
  picks: [],
  picksFolder: null,
  final: { count: 0, webUrl: null, photos: [], coverId: null, note: null, notePreset: null, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 },
  video: null,
  link: { url: "https://www.tinyhumans.photography/gallery", sms: "Hi No! Your finished photos are ready: https://www.tinyhumans.photography/gallery Sign in with the email you booked with and we'll send you a code. Tiny Humans" },
  balance: { dueCents: 14900, paid: false },
  ...over,
});
const made = (enabled: boolean, count = 36, g: AdminGalleryView | null = gallery()): ClientGalleryView => ({
  enabled,
  connected: true,
  folder: { state: "made", name: "Baby Mateo", webUrl: "https://onedrive.example/Baby%20Mateo", peek: { webUrl: "https://onedrive.example/Baby%20Mateo/Sneak%20peek", count }, error: null },
  gallery: g,
});

/** The gallery's step bar (owner, Dec 16): one step at a time, opening on where the gallery is now. */
const step = (page: Page, name: "Sneak peek" | "Picks" | "Deliver" | "RAW") =>
  page.getByRole("group", { name: "Gallery steps" }).getByRole("button", { name: new RegExp(`${name}$`) }).click();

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
  await expect(page.getByText("Off: families get Pixieset")).toBeVisible();
  await expect(page.getByText("This switch doesn't touch OneDrive", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Turn the client gallery on" }).click();
  await expect(page.getByText("Client gallery is on.")).toBeVisible();
  await expect(page.getByText("On: families get the new gallery")).toBeVisible();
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
    if (body.action === "limit") return route.fulfill({ json: { view: made(true, 36, gallery({ limit: { owner: 25, bundle: 20, extras: 0, total: 25, full: false, fullBought: false } })), lead } });
    return route.fulfill({ json: { view: made(true, 36, gallery({ stage: "peek", sneakPeekSentAt: "2026-12-03T17:00:00.000Z", limit: { owner: 25, bundle: 20, extras: 0, total: 25, full: false, fullBought: false } })), lead: { ...lead, after, gallery: { stage: "peek" as const, picksAt: null } } } });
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

test("their picks: thumbnails, copied into Their picks, Copy again and Reopen sneak peek (also on Deliver while editing)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `IMG_000${n}.jpg`, sent: true, extra: false }));
  const editing = gallery({ stage: "editing", picksSentAt: "2026-12-04T15:00:00.000Z", picks, limit: { owner: null, bundle: 3, extras: 0, total: 3, full: false, fullBought: false }, picksFolder: { name: "Their picks", webUrl: "https://onedrive.example/picks", count: 2, again: null } });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string };
    sent.push(body.action);
    const g = body.action === "copy" ? { ...editing, picksFolder: { name: "Their picks", webUrl: "https://onedrive.example/picks", count: 3, again: null } } : gallery({ stage: "peek", picks: picks.map((p) => ({ ...p, sent: false })), limit: editing.limit, picksFolder: { name: "Their picks", webUrl: "https://onedrive.example/picks", count: 3, again: null } });
    return route.fulfill({ json: { view: made(true, 36, g), lead } });
  });
  await openCard(page, made(true, 36, editing));
  // picks in: the card opens on Deliver, with the delivery to-do and Add to calendar
  await expect(page.getByRole("group", { name: "Gallery steps" }).getByRole("button", { name: /Deliver$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("To do: deliver 3 photos by Dec 9")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add the delivery to your calendar" })).toHaveAttribute("href", `/api/admin/todos/calendar?reference=${lead.reference}`);
  // picked the wrong ones (owner, Dec 18): Reopen sneak peek is on Deliver too while editing
  await expect(page.getByText("Picked the wrong ones? Reopen their sneak peek: they change their picks and send them again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reopen sneak peek" })).toBeEnabled();
  await step(page, "Picks");
  await expect(page.getByText("3 of 3 chosen, sent Dec 4, 2026")).toBeVisible();
  await expect(page.getByRole("img", { name: "IMG_0001.jpg" })).toBeVisible();
  await expect(page.getByText("2 of 3 copied into OneDrive", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Their picks" })).toHaveAttribute("href", "https://onedrive.example/picks");
  await page.getByRole("button", { name: "Copy again" }).click();
  await expect(page.getByText("✓ Copied into OneDrive › Clients/Baby Mateo/Their picks")).toBeVisible();
  await page.getByRole("button", { name: "Reopen sneak peek" }).click();
  await expect(page.getByRole("status")).toHaveText("Sneak peek reopened: they can change their picks and send them again. Text them so they know. The new ones go into Their picks updated.");
  await expect(page.getByRole("button", { name: "Reopen sneak peek" })).toBeDisabled();
  expect(sent).toEqual(["copy", "unlock"]);

  // they chose again (owner, Dec 14): the card names the new folder and says the older one can go
  await openCard(page, made(true, 36, { ...editing, picksFolder: { name: "Their picks updated", webUrl: "https://onedrive.example/updated", count: 3, again: "2026-12-14T15:00:00.000Z" } }));
  await step(page, "Picks");
  await expect(page.getByText("✓ Copied into OneDrive › Clients/Baby Mateo/Their picks updated")).toBeVisible();
  await expect(page.getByText("They chose again on Dec 14, 2026. These are the new ones: you can trash the older picks folder in OneDrive.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Their picks updated" })).toHaveAttribute("href", "https://onedrive.example/updated");
});

test("2 · Their picks: Download their picks, straight from OneDrive into one zip, no OneDrive needed (owner, Dec 18)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `DSC0000${n}.ARW`, sent: n < 3, extra: false }));
  const editing = gallery({ stage: "peek", picks, limit: { owner: null, bundle: 3, extras: 0, total: 3, full: false, fullBought: false } });
  const asked: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery/downloads", (route) => {
    const body = route.request().postDataJSON() as { reference: string; itemIds: string[] };
    asked.push(body);
    return route.fulfill({ json: { files: body.itemIds.map((id) => ({ id, name: `DSC0000${id.slice(1)}.ARW`, url: `/__raw/${id}.ARW` })) } });
  });
  await page.route("**/__raw/*", (route) => route.fulfill({ body: "raw bytes", contentType: "image/x-sony-arw" }));
  // a computer's "Save as" box, faked: it keeps the zip's name and size
  await page.addInitScript(() => {
    const w = window as unknown as { showSaveFilePicker: unknown; savedZip: { name: string; bytes: number } };
    w.showSaveFilePicker = async (o: { suggestedName: string }) => {
      let bytes = 0;
      return { createWritable: async () => new WritableStream<Uint8Array>({ write: (c) => void (bytes += c.length), close: () => void (w.savedZip = { name: o.suggestedName, bytes }) }) };
    };
  });
  await openCard(page, made(true, 36, editing));
  await step(page, "Picks");
  // only the ones they sent
  await page.getByRole("button", { name: "Download their picks (2)" }).click();
  await expect(page.getByRole("status")).toHaveText("✓ 2 photos downloaded.");
  expect(asked).toEqual([{ reference: lead.reference, itemIds: ["P1", "P2"] }]);
  const zip = await page.evaluate(() => (window as unknown as { savedZip: { name: string; bytes: number } }).savedZip);
  expect(zip.name).toBe("Baby Mateo - Their picks.zip");
  expect(zip.bytes).toBeGreaterThan(2 * "raw bytes".length);
  // nothing sent yet: no button
  await openCard(page, made(true, 36, gallery({ stage: "peek", picks: picks.map((p) => ({ ...p, sent: false })), limit: editing.limit })));
  await step(page, "Picks");
  await expect(page.getByRole("button", { name: /^Download their picks/ })).toHaveCount(0);
});

test("Reopen sneak peek after delivery: their finished photos stay, and the owner says how many more they can choose (owner, Dec 18)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [1, 2].map((n) => ({ id: `P${n}`, name: `DSC0000${n}.ARW`, sent: true, extra: false }));
  const limit = { owner: null, bundle: 2, extras: 0, total: 2, full: false, fullBought: false };
  const fin = { count: 2, webUrl: "https://onedrive.example/finished", photos: [{ id: "F1", name: "Mateo-1.jpg" }, { id: "F2", name: "Mateo-2.jpg" }], coverId: "F1", note: "Enjoy!", notePreset: null, deliveredAt: "2026-12-04T18:00:00.000Z", closesAt: "2027-03-04T18:00:00.000Z", extrasReadyAt: null, pending: 0 };
  const done = gallery({ stage: "final", picksSentAt: "2026-12-04T15:00:00.000Z", picks, limit, final: fin });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string; count?: number };
    sent.push({ action: body.action, count: body.count });
    return route.fulfill({ json: { view: made(true, 36, gallery({ ...done, limit: { ...limit, owner: 4, total: 4 } })), lead } });
  });
  await openCard(page, made(true, 36, done));
  await expect(page.getByText("✓ Delivered Dec 4, 2026.", { exact: false })).toBeVisible();
  // delivered: a number, not the plain button that hides their finished photos
  await expect(page.getByText("Picked the wrong ones? Reopen their sneak peek: they change their picks and send them again.")).toHaveCount(0);
  const how = page.getByLabel("Picked the wrong ones? How many more can they choose?");
  await expect(how).toHaveValue("1");
  await how.fill("2");
  await expect(page.getByText("Their finished photos stay. Their gallery says “You can choose 2 more” and opens their sneak peek, with the watermark. What they send goes into a new folder in OneDrive, “New picks”, next to Their picks: those are the ones to edit.")).toBeVisible();
  await page.getByRole("button", { name: "Reopen sneak peek" }).click();
  await expect(page.getByRole("status")).toHaveText("Sneak peek reopened: their gallery now lets them choose 2 more photos. Text them so they know.");
  expect(sent).toEqual([{ action: "reopen-more", count: 2 }]);
  // still delivered: nothing hid
  await expect(page.getByText("✓ Delivered Dec 4, 2026.", { exact: false })).toBeVisible();
  // the same under Picks
  await step(page, "Picks");
  await expect(page.getByLabel("Picked the wrong ones? How many more can they choose?")).toBeVisible();
  await page.getByLabel("Picked the wrong ones? How many more can they choose?").fill("");
  await expect(page.getByRole("button", { name: "Reopen sneak peek" })).toBeDisabled();
});

test("what they choose after delivery: in New picks, with its own button; Copy again only when some are missing (owner, Dec 18)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  const picks = [1, 2, 3, 4].map((n) => ({ id: `P${n}`, name: `DSC0000${n}.ARW`, sent: true, extra: false, late: n > 2 }));
  const limit = { owner: 4, bundle: 2, extras: 0, total: 4, full: false, fullBought: false };
  const fin = { count: 2, webUrl: "https://onedrive.example/finished", photos: [{ id: "F1", name: "Mateo-1.jpg" }, { id: "F2", name: "Mateo-2.jpg" }], coverId: "F1", note: "Enjoy!", notePreset: null, deliveredAt: "2026-12-04T18:00:00.000Z", closesAt: "2027-03-04T18:00:00.000Z", extrasReadyAt: null, pending: 2 };
  const their = { name: "Their picks", webUrl: "https://onedrive.example/picks", count: 2, again: null };
  const at = (copied: number, pending = 2) =>
    made(true, 36, gallery({ stage: "final", picksSentAt: "2026-12-04T15:00:00.000Z", picks, limit, final: { ...fin, pending }, picksFolder: their, newPicksFolder: { name: "New picks", webUrl: "https://onedrive.example/new", count: copied } }));
  await openCard(page, at(2));
  await expect(page.getByText("They sent 2 extra photos to edit (in New picks).", { exact: false })).toBeVisible();
  await step(page, "Picks");
  await expect(page.getByText("✓ 2 new picks since delivery, in OneDrive › Clients/Baby Mateo/New picks: those are the ones to edit.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open New picks" })).toHaveAttribute("href", "https://onedrive.example/new");
  await expect(page.getByRole("link", { name: "Open Their picks" })).toBeVisible();
  // Their picks has the first 2: nothing missing
  await expect(page.getByRole("button", { name: "Copy again" })).toHaveCount(0);
  await openCard(page, at(1));
  await step(page, "Picks");
  await expect(page.getByText("1 of 2 new picks copied into OneDrive › Clients/Baby Mateo/New picks so far.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy again" })).toBeVisible();
  // after "your extra photos are ready"
  await openCard(page, at(2, 0));
  await step(page, "Picks");
  await expect(page.getByText("Their last new picks are in OneDrive › Clients/Baby Mateo/New picks.")).toBeVisible();
});

test("extra photos they bought: how many, which ones, and whether they're sent (owner, Dec 13)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  const limit = { owner: null, bundle: 20, extras: 5, total: 25, full: false, fullBought: false };
  const picks = (n: number, sent: number) => Array.from({ length: n }, (_, i) => ({ id: `P${i + 1}`, name: `IMG_${i + 1}.jpg`, sent: i < sent, extra: i >= 20 }));
  const at = (n: number, sent: number, copied: number) => made(true, 36, gallery({ stage: "editing", picksSentAt: "2026-12-04T15:00:00.000Z", limit, picks: picks(n, sent), picksFolder: { name: "Their picks", webUrl: "https://onedrive.example/picks", count: copied, again: null } }));
  const box = page.getByRole("group", { name: "Extra photos they bought" });

  await openCard(page, at(20, 20, 20));
  await step(page, "Picks");
  await expect(box).toContainText("They bought 5 extra photos");
  await expect(box).toContainText("They haven't chosen them yet (20 of 25 chosen so far).");
  await expect(box.getByRole("img")).toHaveCount(0);

  await openCard(page, at(23, 20, 20));
  await step(page, "Picks");
  await expect(box).toContainText("3 of 5 chosen so far. They haven't pressed Send yet.");

  await openCard(page, at(25, 25, 25));
  await step(page, "Picks");
  await expect(box.getByRole("img")).toHaveCount(5);
  await expect(box).toContainText("These are the ones (chosen after their first 20):");
  await expect(box).toContainText("IMG_21.jpg, IMG_22.jpg, IMG_23.jpg, IMG_24.jpg, IMG_25.jpg");
  await expect(box).toContainText("✓ Sent, and copied into Their picks with the rest.");
  await expect(page.getByText("+8 more")).toBeVisible();
});

test("2 · Their picks: the portfolio question asked again in their gallery, and what they said (owner, Dec 13)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const at = "2026-12-13T15:00:00.000Z";
  let view = gallery({ stage: "editing", picksSentAt: at });
  await openCard(page, made(true, 36, view));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36, view) } }));
  const line = page.getByText("Portfolio, asked again after they sent their picks:", { exact: false });
  const shows = async (secondAsk: AdminGalleryView["secondAsk"], text: string, stage: AdminGalleryView["stage"] = "editing") => {
    view = gallery({ stage, picksSentAt: at, secondAsk });
    // the card stays open after a reload (?lead=)
    await page.reload();
    await step(page, "Picks");
    await expect(line).toContainText(text);
  };
  await step(page, "Picks");
  await expect(page.getByText("2 · Their picks")).toBeVisible();
  await expect(line).toHaveCount(0);
  await shows({ answer: "waiting", at: null, where: null }, "no answer yet.");
  await shows({ answer: "waiting", at: null, where: null }, "they didn't answer, so their photos stay private.", "final");
  await shows({ answer: "declined", at, where: null }, "they said no, thanks (Dec 13, 2026). Their photos stay private.");
  await shows({ answer: "portfolio", at, where: "Website: Yes · Instagram: No" }, "they said yes (Dec 13, 2026)! Website: Yes · Instagram: No. Their new release is signed.");
  await shows({ answer: "faceless", at, where: null }, "they said yes, but without showing any faces (Dec 13, 2026). Their new release is signed.");
  await shows({ answer: "private", at, where: null }, "they signed to keep their photos private (Dec 13, 2026).");
});

test("3 · Deliver: Finished pictures, fewer than their picks warns, cover and note, deliver with the email, then extras ready", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `IMG_000${n}.jpg`, sent: true, extra: false }));
  const finished = [{ id: "F1", name: "Mateo-1.jpg" }, { id: "F2", name: "Mateo-2.jpg" }];
  const base = { stage: "editing" as const, picksSentAt: "2026-12-04T15:00:00.000Z", picks, limit: { owner: null, bundle: 3, extras: 0, total: 3, full: false, fullBought: false } };
  const preset = "It was such a pleasure photographing Mateo and being part of something so beautiful.";
  const editing = gallery({ ...base, final: { count: 2, webUrl: "https://onedrive.example/finished", photos: finished, coverId: null, note: null, notePreset: preset, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 } });
  const deliveredAt = "2026-12-04T18:00:00.000Z";
  const done = (extrasReadyAt: string | null) =>
    gallery({ ...base, stage: "final", final: { count: 2, webUrl: "https://onedrive.example/finished", photos: finished, coverId: "F2", note: "Enjoy!", notePreset: null, deliveredAt, closesAt: "2027-03-04T18:00:00.000Z", extrasReadyAt, pending: extrasReadyAt ? 0 : 1 } });
  const emailed = { ...lead, after: { ...lead.after!, gallery: { status: "sent" as const, at: deliveredAt, error: null } }, gallery: { stage: "final" as const, picksAt: base.picksSentAt } };
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string };
    sent.push(body);
    if (body.action === "deliver") return route.fulfill({ json: { view: made(true, 36, done(null)), lead: emailed } });
    return route.fulfill({ json: { view: made(true, 36, done("2026-12-06T15:00:00.000Z")), lead: emailed } });
  });
  await openCard(page, made(true, 36, editing));
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: sent.length ? { ...list, leads: [emailed] } : list }));
  await expect(page.getByText("3 · Deliver")).toBeVisible();
  await expect(page.getByText("Folder: Clients/Baby Mateo/Finished pictures · 2 photos found")).toBeVisible();
  // (the family folder and Sneak peek have their own "Open in OneDrive" above)
  await expect(page.getByRole("link", { name: "Open in OneDrive" }).last()).toHaveAttribute("href", "https://onedrive.example/finished");
  await expect(page.getByText("They picked 3; 2 are in Finished pictures. You can still deliver.")).toBeVisible();
  await expect(page.getByText("Balance: not paid yet ($149). They can look now; downloads unlock when they pay.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Use Mateo-2.jpg as the cover" }).click();
  await expect(page.getByRole("button", { name: "Use Mateo-2.jpg as the cover" })).toHaveAttribute("aria-pressed", "true");
  // the note comes written for them (owner, Dec 17), in the language they chose; the owner can change it or put it back
  const noteBox = page.getByLabel("Note for the family");
  await expect(noteBox).toHaveValue(preset);
  await expect(page.getByText("Written for you in English, the language they chose.", { exact: false })).toBeVisible();
  await noteBox.fill("Enjoy!");
  await page.getByRole("button", { name: "Put the written note back" }).click();
  await expect(noteBox).toHaveValue(preset);
  await noteBox.fill("Enjoy!");
  await page.getByRole("button", { name: "Deliver and email the family" }).click();
  await expect(page.getByText("✓ Delivered Dec 4, 2026. Open until Mar 4, 2027.")).toBeVisible();
  await expect(page.getByText("They sent 1 extra photo to edit.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Email them: your extra photos are ready" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent: their extra photos are ready.");
  await expect(page.getByText("Last sent Dec 6, 2026.", { exact: false })).toBeVisible();
  expect(sent).toEqual([{ reference: lead.reference, action: "deliver", email: true, cover: "F2", note: "Enjoy!" }, { reference: lead.reference, action: "extras-ready" }]);
});

test("3 · Deliver: after the gallery email went out, Send the gallery email again in the language picked", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const finished = [{ id: "F1", name: "Diana-1.jpg" }];
  const done = made(true, 0, gallery({ finalOnly: true, stage: "final", finalWatermark: false, final: { count: 1, webUrl: "https://onedrive.example/finished", photos: finished, coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-12-09T02:07:00.000Z", closesAt: "2027-03-09T02:07:00.000Z", extrasReadyAt: null, pending: 0 } }));
  const emailed = (at: string): Lead => ({ ...lead, locale: "en", after: { ...lead.after!, gallery: { status: "sent", at, error: null } }, gallery: { stage: "final", picksAt: null } });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { view: done, lead: emailed("2026-12-11T16:00:00.000Z") } });
  });
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { ...list, leads: [emailed(sent.length ? "2026-12-11T16:00:00.000Z" : "2026-12-09T02:07:00.000Z")] } }));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: done } }));
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();

  await expect(page.getByText("Gallery email sent Dec 8, 2026. If they can't find it, send it again, in English or Spanish.")).toBeVisible();
  await expect(page.getByLabel("Language", { exact: true })).toHaveValue("en");
  await page.getByLabel("Language", { exact: true }).selectOption("es");
  await page.getByRole("button", { name: "Send the gallery email again" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent again to family@example.com, in Spanish. Ask them to check Spam and Promotions too.");
  await expect(page.getByText("Gallery email sent Dec 11, 2026.", { exact: false })).toBeVisible();
  expect(sent).toEqual([{ reference: lead.reference, action: "email-gallery-again", locale: "es" }]);
});

test("3 · Deliver: drag a photo to change their order, See what they see, and their gallery link to copy or text (owner, Dec 17)", async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const finished = ["F1", "F2", "F3"].map((id, i) => ({ id, name: `Mateo-${i + 1}.jpg` }));
  const fin = (deliveredAt: string | null) => ({ count: 3, webUrl: "https://onedrive.example/finished", photos: finished, coverId: "F1", note: null, notePreset: null, deliveredAt, closesAt: deliveredAt ? "2027-03-04T18:00:00.000Z" : null, extrasReadyAt: null, pending: 0 });
  // the server answers with the photos in the order it saved
  let order = finished;
  const editing = () => made(true, 36, gallery({ stage: "editing", final: { ...fin(null), photos: order } }));
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { ids: string[] };
    sent.push(body);
    order = body.ids.map((id) => finished.find((p) => p.id === id)!);
    return route.fulfill({ json: { view: editing(), lead } });
  });
  await openCard(page, editing());
  await expect(page.getByText("3 · Deliver")).toBeVisible();
  await expect(page.getByText("Tap a photo to make it the cover. To change the order their gallery shows, drag a photo", { exact: false })).toBeVisible();

  // drag Mateo-1 onto Mateo-3's place: saved when it's let go
  await page.getByRole("button", { name: "Photo 1:" }).scrollIntoViewIfNeeded();
  const box = async (n: number) => (await page.getByRole("button", { name: `Photo ${n}:` }).boundingBox())!;
  const from = await box(1);
  const to = await box(3);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toHaveText("Order saved: their gallery will show the photos this way.");
  await expect(page.getByRole("button", { name: "Photo 3: use Mateo-1.jpg as the cover" })).toBeVisible();
  // a drag doesn't change the cover
  await expect(page.getByRole("button", { name: "use Mateo-1.jpg as the cover" })).toHaveAttribute("aria-pressed", "true");
  // from the keyboard: Shift + an arrow moves the focused photo
  await page.getByRole("button", { name: "Photo 1: use Mateo-2.jpg as the cover" }).focus();
  await page.keyboard.press("Shift+ArrowRight");
  expect(sent).toEqual([
    { reference: lead.reference, action: "final-order", ids: ["F2", "F3", "F1"] },
    { reference: lead.reference, action: "final-order", ids: ["F3", "F2", "F1"] },
  ]);

  // their gallery as they'll get it, with the cover and note on the card right now (not saved yet)
  await page.getByRole("button", { name: "use Mateo-2.jpg as the cover" }).click();
  await page.getByLabel("Note for the family").fill("Enjoy, Maria!");
  const see = page.getByRole("link", { name: "See what they see" });
  await expect(see).toHaveAttribute("href", `/gallery/preview?b=${lead.reference}`);
  await expect(see).toHaveAttribute("target", "_blank");
  await see.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
  await see.click();
  const draft = JSON.parse((await page.evaluate(() => localStorage.getItem("th-gallery-preview"))) ?? "null") as { reference: string; cover: string; note: string };
  expect(draft).toMatchObject({ reference: lead.reference, cover: "F2", note: "Enjoy, Maria!" });
  // no gallery link to send before delivery
  await expect(page.getByRole("button", { name: "Copy gallery link" })).toHaveCount(0);

  // delivered: copy their link, or text it to them
  const delivered = made(true, 36, gallery({ stage: "final", final: fin("2026-12-04T18:00:00.000Z") }));
  await page.unroute("**/api/admin/client-gallery?*");
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: delivered } }));
  // (the card stays open after a reload)
  await page.reload();
  const text = page.getByRole("link", { name: "Text gallery link" });
  await expect(text).toHaveAttribute("href", /^sms:\+1\d{10}\?&body=Hi%20No!%20Your%20finished%20photos%20are%20ready%3A%20https%3A%2F%2Fwww\.tinyhumans\.photography%2Fgallery%20/);
  await page.getByRole("button", { name: "Copy gallery link" }).click();
  await expect(page.getByRole("status")).toHaveText("Link copied. Paste it in a text or email: they sign in with the email they booked with and get a code.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://www.tinyhumans.photography/gallery");
});

test("3 · Deliver: the watermark until they pay (on by default), and a closed gallery says so with no buttons", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const finished = [{ id: "F1", name: "Mateo-1.jpg" }];
  const fin = (deliveredAt: string | null, closesAt: string | null) => ({ count: 1, webUrl: null, photos: finished, coverId: null, note: null, notePreset: null, deliveredAt, closesAt, extrasReadyAt: null, pending: 0 });
  const editing = gallery({ stage: "editing", final: fin(null, null) });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { on: boolean };
    sent.push(body);
    return route.fulfill({ json: { view: made(true, 36, { ...editing, finalWatermark: body.on }), lead } });
  });
  await openCard(page, made(true, 36, editing));
  const mark = page.getByRole("checkbox", { name: "Watermark until they pay" });
  await expect(mark).toBeChecked();
  // the switch follows the server's answer (a controlled checkbox), so click rather than uncheck
  await mark.click();
  await expect(page.getByRole("status")).toHaveText("Watermark off: their photos show clean (downloads still wait until they pay).");
  await expect(mark).not.toBeChecked();
  expect(sent).toEqual([{ reference: lead.reference, action: "final-watermark", on: false }]);
});

test("3 · Deliver: once they've paid, the watermark switch shows off and can't be turned on (owner, Dec 17)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const fin = { count: 1, webUrl: null, photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: null, note: null, notePreset: null, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 };
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await openCard(page, made(true, 36, gallery({ stage: "editing", finalWatermark: true, final: fin, balance: { dueCents: 14900, paid: true } })));
  const mark = page.getByRole("checkbox", { name: "Watermark until they pay" });
  await expect(mark).not.toBeChecked();
  await expect(mark).toBeDisabled();
  await expect(page.getByText("They've paid, so their photos show no watermark.")).toBeVisible();
});

test("3 · Deliver: a closed gallery (day 90) says when it closed; Open 30 more days opens it again", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const fin = (closesAt: string) => ({ count: 1, webUrl: null, photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-12-04T18:00:00.000Z", closesAt, extrasReadyAt: null, pending: 0 });
  const closed = gallery({ stage: "closed", final: fin("2027-03-04T18:00:00.000Z") });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { view: made(true, 36, gallery({ stage: "final", final: fin("2027-04-10T18:00:00.000Z") })), lead } });
  });
  await openCard(page, made(true, 36, closed));
  await expect(page.getByText('Closed Mar 4, 2027. They see "This gallery is closed" and how to reach you.')).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Watermark until they pay" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Email them: your extra photos are ready" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Deliver and email the family" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open 30 more days" }).click();
  await expect(page.getByRole("status")).toHaveText("Open again for 30 days: they can sign in again. Let them know, or press Email the family.");
  await expect(page.getByText("✓ Delivered Dec 4, 2026. Open until Apr 10, 2027.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add 30 more days" })).toBeVisible();
  expect(sent).toEqual([{ reference: lead.reference, action: "more-days" }]);
});

test("Settings: Try it with a test family makes one with the owner's email, then shows it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await signedInAdmin(page);
  await page.route("**/api/admin/spanish", (route) => route.fulfill({ json: { enabled: false, published: false, issues: [] } }));
  await page.route("**/api/admin/client-gallery/settings", (route) => route.fulfill({ json: { enabled: false, databaseConfigured: true } }));
  const sent: Record<string, string>[] = [];
  await page.route("**/api/admin/client-gallery/test", (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ json: { family: null } });
    const body = route.request().postDataJSON() as Record<string, string>;
    sent.push(body);
    return route.fulfill({ json: { family: { reference: "TH-20261204-5555", parentName: body.firstName, email: body.email, babyName: body.babyName, locale: body.locale } } });
  });
  await page.goto("/admin/settings");
  await expect(page.getByText("Try it with a test family")).toBeVisible();
  await page.getByLabel("Your first name").fill("Adrian");
  await page.getByLabel("Your email").fill("owner@example.com");
  await expect(page.getByLabel("Baby's name")).toHaveValue("Test");
  await page.getByLabel("Emails and gallery in").selectOption("es");
  await page.getByRole("button", { name: "Make a test family" }).click();
  await expect(page.getByText("✓ Your test family: Adrian (Baby Test) · TH-20261204-5555 · owner@example.com.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make a test family" })).toHaveCount(0);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ firstName: "Adrian", email: "owner@example.com", babyName: "Test", locale: "es" });
  expect(sent[0].bundleId).toBeTruthy();
});

test("a test family's card: the Test family tag and Pretend they paid", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const testLead: Lead = { ...lead, test: true };
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { on: boolean };
    sent.push(body);
    return route.fulfill({ json: { view: made(true, 36, gallery({ balance: { dueCents: body.on ? 0 : 14900, paid: body.on } })), lead: testLead } });
  });
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { ...list, leads: [testLead] } }));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36) } }));
  await page.goto("/admin/leads");
  await expect(page.getByText("Test family", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "View details" }).click();
  const paid = page.getByRole("checkbox", { name: "Pretend they paid" });
  await expect(paid).not.toBeChecked();
  await paid.click();
  await expect(page.getByRole("status")).toHaveText("Pretending they paid: downloads open and the logo comes off.");
  await expect(paid).toBeChecked();
  expect(sent).toEqual([{ reference: lead.reference, action: "test-paid", on: true }]);
});

test("a real family's card has no Pretend they paid", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await openCard(page, made(true, 36));
  await expect(page.getByText("1 · Sneak peek")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Pretend they paid" })).toHaveCount(0);
});

test("a family whose sneak peek went out on Pixieset: Deliver on the new site instead shows only Deliver, and Back to Pixieset undoes it", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const pixieset: Lead = { ...lead, after: { ...lead.after!, sessionDone: { status: "sent", at: "2026-11-20T15:00:00.000Z", error: null } } };
  const finished = [{ id: "F1", name: "Diana-1.jpg" }, { id: "F2", name: "Diana-2.jpg" }];
  const fin = (deliveredAt: string | null) => ({ count: 2, webUrl: "https://onedrive.example/finished", photos: finished, coverId: null, note: null, notePreset: null, deliveredAt, closesAt: deliveredAt ? "2027-03-05T15:00:00.000Z" : null, extrasReadyAt: null, pending: 0 });
  const here = (deliveredAt: string | null) => made(true, 0, gallery({ finalOnly: true, stage: deliveredAt ? "final" : "new", final: fin(deliveredAt) }));
  const sent: { action: string; on?: boolean }[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string; on?: boolean };
    sent.push(body);
    const view = body.action === "deliver" ? here("2026-12-05T15:00:00.000Z") : body.on === false ? made(true, 0, gallery({ final: fin(null) })) : here(null);
    return route.fulfill({ json: { view, lead: pixieset } });
  });
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { ...list, leads: [pixieset] } }));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 0, gallery({ final: fin(null) })) } }));
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();

  // as today: they finish on Pixieset, and the folder box keeps Change folder
  await expect(page.getByText("Their sneak peek went out with a Pixieset link.", { exact: false })).toBeVisible();
  await expect(page.getByText("1 · Sneak peek")).toHaveCount(0);
  await expect(page.getByLabel("Final gallery link (optional)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change folder" })).toBeVisible();

  await page.getByRole("button", { name: "Deliver on the new site instead" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved. Export the edited photos into Finished pictures, then press Deliver below.");
  await expect(page.getByText("Deliver on the new site", { exact: true })).toBeVisible();
  await expect(page.getByText("Their sneak peek and picks were on Pixieset, so their gallery shows only the finished photos.")).toBeVisible();
  await expect(page.getByText("Folder: Clients/Baby Mateo/Finished pictures · 2 photos found")).toBeVisible();
  await expect(page.getByText("1 · Sneak peek")).toHaveCount(0);
  await expect(page.getByText("2 · Their picks")).toHaveCount(0);
  await expect(page.getByLabel("Final gallery link (optional)")).toHaveCount(0);

  await page.getByRole("button", { name: "Back to Pixieset" }).click();
  await expect(page.getByRole("status")).toHaveText("Back to Pixieset: its boxes are below.");
  await expect(page.getByLabel("Final gallery link (optional)")).toBeVisible();

  await page.getByRole("button", { name: "Deliver on the new site instead" }).click();
  await page.getByRole("button", { name: "Save without emailing" }).click();
  await expect(page.getByText("✓ Delivered Dec 5, 2026. Open until Mar 5, 2027.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to Pixieset" })).toHaveCount(0);
  expect(sent).toEqual([
    { reference: lead.reference, action: "final-only", on: true },
    { reference: lead.reference, action: "final-only", on: false },
    { reference: lead.reference, action: "final-only", on: true },
    { reference: lead.reference, action: "deliver", email: false, cover: "F1", note: "" },
  ]);
});

// Tiny Life at Home (owner, Dec 12): "Finalized video" in their folder, and what's in it on "3 · Deliver".
test("a family with a video: the folder is listed, and Deliver says if the video is in", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const webUrl = "https://onedrive.example/Baby%20Mateo/Finalized%20video";
  const final = { ...gallery().final, count: 2, photos: [{ id: "E1", name: "E1.jpg" }, { id: "E2", name: "E2.jpg" }] };
  let video: AdminGalleryView["video"] = { webUrl, files: [] };
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: list }));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36, gallery({ stage: "editing", final, video })) } }));
  const open = async () => {
    await page.goto("/admin/leads");
    await page.getByRole("button", { name: "View details" }).click();
  };
  await open();
  await expect(page.getByRole("list", { name: "Folders inside Baby Mateo" })).toContainText("Finalized video");
  await expect(page.getByText("Video: Clients/Baby Mateo/Finalized video · no video yet")).toBeVisible();
  await expect(page.getByText("Their video isn't in yet. You can still deliver.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the video folder" })).toHaveAttribute("href", webUrl);
  await expect(page.getByRole("button", { name: "Deliver and email the family" })).toBeEnabled();

  video = { webUrl, files: [{ name: "Mateo.mov", mp4: false }] };
  await open();
  await expect(page.getByText("Video: Clients/Baby Mateo/Finalized video · 1 video found")).toBeVisible();
  await expect(page.getByText("Mateo.mov may not play on every phone. Export it as MP4 (H.264) and replace it.")).toBeVisible();

  // every other bundle: nothing about a video
  video = null;
  await open();
  await expect(page.getByText("Folder: Clients/Baby Mateo/Finished pictures", { exact: false })).toBeVisible();
  await expect(page.getByText("Finalized video", { exact: false })).toHaveCount(0);
});

test("Full edited gallery, Let them download the finished photos, and the RAW files box (owner, Dec 15)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const fin = { count: 1, webUrl: null, photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: null, note: null, notePreset: null, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 };
  let now = gallery({ final: fin });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string; on?: boolean };
    sent.push(body);
    if (body.action === "full-gallery") now = { ...now, fullGallery: body.on!, limit: { ...now.limit, full: body.on! } };
    if (body.action === "final-downloads") now = { ...now, finalDownloads: body.on! };
    if (body.action === "peek-downloads") now = { ...now, peekDownloads: body.on! };
    if (body.action === "sneak-peek") now = { ...now, stage: "peek", sneakPeekSentAt: "2026-12-15T19:00:00.000Z" };
    if (body.action === "raw-ready") now = { ...now, raw: { ...now.raw, readyAt: "2026-12-15T20:00:00.000Z" } };
    return route.fulfill({ json: { view: made(true, 36, now), lead } });
  });
  await openCard(page, made(true, 36, now));
  // the card loads again after a send: it gets the state now
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36, now) } }));

  // nothing to deliver before the sneak peek, until it's a full edited gallery: then Deliver shows right away
  await expect(page.getByText("3 · Deliver")).toHaveCount(0);
  const full = page.getByRole("checkbox", { name: "Full edited gallery (every photo, they don't choose)" });
  await expect(full).not.toBeChecked();
  await full.click();
  await expect(page.getByRole("status")).toHaveText("Full edited gallery: they don't choose. Export every edited photo into Finished pictures, then deliver.");
  await expect(full).toBeChecked();
  await expect(page.getByText("You can skip the sneak peek", { exact: false })).toBeVisible();
  await step(page, "Deliver");
  await expect(page.getByText("3 · Deliver")).toBeVisible();

  const finalDl = page.getByRole("checkbox", { name: "Let them download the finished photos" });
  await expect(finalDl).toBeChecked();
  await finalDl.click();
  await expect(page.getByRole("status")).toHaveText("Downloads off: their gallery is view only, even after they pay.");
  await expect(finalDl).not.toBeChecked();
  await expect(page.getByText(/^Balance: not paid yet \(.+\)\. They can look now\. The email adds/)).toBeVisible();

  // RAW files: off by default; on, then "your RAW files are ready" once their gallery is open
  await step(page, "RAW");
  await expect(page.getByText("The original files in Clients/Baby Mateo/Sneak peek · 36 files")).toBeVisible();
  const raw = page.getByRole("checkbox", { name: "Let them download the RAW files" });
  await expect(raw).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Email them: your RAW files are ready" })).toHaveCount(0);
  await raw.click();
  await expect(raw).toBeChecked();
  await expect(page.getByRole("button", { name: "Email them: your RAW files are ready" })).toBeDisabled();
  await expect(page.getByText("Their gallery opens when you email the sneak peek (or deliver).", { exact: false })).toBeVisible();
  await step(page, "Sneak peek");
  await page.getByRole("button", { name: "Email the sneak peek" }).click();
  await step(page, "RAW");
  await page.getByRole("button", { name: "Email them: your RAW files are ready" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent: their RAW files are ready to download.");
  await expect(page.getByText("Last sent Dec 15, 2026.")).toBeVisible();
  expect(sent).toEqual([
    { reference: lead.reference, action: "full-gallery", on: true },
    { reference: lead.reference, action: "final-downloads", on: false },
    { reference: lead.reference, action: "peek-downloads", on: true },
    { reference: lead.reference, action: "sneak-peek" },
    { reference: lead.reference, action: "raw-ready" },
  ]);
});

test("bought on the extras page: Full edited gallery stays on, and the card says they bought the RAW files", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const bought = gallery({ stage: "peek", sneakPeekSentAt: "2026-12-03T17:00:00.000Z", limit: { owner: null, bundle: 20, extras: 0, total: 20, full: true, fullBought: true }, raw: { bought: true, readyAt: null } });
  await openCard(page, made(true, 36, bought));
  await step(page, "Sneak peek");
  const full = page.getByRole("checkbox", { name: "Full edited gallery (every photo, they don't choose)" });
  await expect(full).toBeChecked();
  await expect(full).toBeDisabled();
  await expect(page.getByText("They bought it on the extras page.")).toBeVisible();
  await step(page, "Picks");
  await expect(page.getByText("Full gallery bought: they don't choose.")).toBeVisible();
  await step(page, "RAW");
  await expect(page.getByText("✓ They bought the RAW files on the extras page.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Let them download the RAW files" })).not.toBeChecked();
});
