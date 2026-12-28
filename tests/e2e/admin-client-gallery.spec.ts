import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Lead, LeadList } from "@/lib/leads/types";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView } from "@/lib/gallery/types";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

// Client gallery (brief 09): the Settings switch, the line on the family's card, and their gallery screen (owner, Dec 19).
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
  payFirst: true,
  finalWatermark: true,
  finalOnly: false,
  sneakPeekSentAt: null,
  picksSentAt: null,
  secondAsk: null,
  picks: [],
  picksFolder: null,
  final: { count: 0, webUrl: null, photos: [], coverId: null, note: null, notePreset: null, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 },
  video: null,
  link: {
    url: "https://www.tinyhumans.photography/gallery",
    sms: "Hi No! Your finished photos are ready: https://www.tinyhumans.photography/gallery Sign in with the email you booked with and we'll send you a code. Tiny Humans",
    withReview: null,
    raw: "Hi No! Your RAW files are ready to download in your gallery: https://www.tinyhumans.photography/gallery Sign in with the email you booked with and we'll send you a code. Tiny Humans",
    extras: "Hi No! Your extra photos are ready in your gallery: https://www.tinyhumans.photography/gallery Sign in with the email you booked with and we'll send you a code. Tiny Humans",
    reopen: {
      change: "Hi No! Your sneak peek is open again, so you can change your picks: https://www.tinyhumans.photography/gallery Tiny Humans",
      more: "Hi No! You can choose {count} more photos from your sneak peek: https://www.tinyhumans.photography/gallery Tiny Humans",
      moreOne: "Hi No! You can choose 1 more photo from your sneak peek: https://www.tinyhumans.photography/gallery Tiny Humans",
      pay: "Hi No! Want more photos from your session? Add them here: https://www.tinyhumans.photography/extras?b=TH&s=x Right after, your gallery lets you choose them from your sneak peek. Tiny Humans",
    },
  },
  roundFolders: false,
  cleanup: { at: null, can: false },
  rounds: [],
  balance: { dueCents: 14900, paid: false },
  bwTerms: { free: 3, priceCents: 500 },
  ...over,
});
const made = (enabled: boolean, count = 36, g: AdminGalleryView | null = gallery()): ClientGalleryView => ({
  enabled,
  connected: true,
  folder: { state: "made", name: "Baby Mateo", webUrl: "https://onedrive.example/Baby%20Mateo", peek: { webUrl: "https://onedrive.example/Baby%20Mateo/Sneak%20peek", count }, error: null },
  gallery: g,
});

/** The text a Messages link opens with. */
async function smsBody(link: Locator): Promise<string> {
  await expect(link).toBeVisible();
  const href = (await link.getAttribute("href")) ?? "";
  expect(href).toMatch(/^sms:\+\d+\?&body=/);
  return decodeURIComponent(href.split("body=")[1]);
}

/** Leads (the list, or one family by ?reference=) and their gallery, as the server answers. */
async function fakeServer(page: Page, view: ClientGalleryView, who: Lead) {
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: new URL(route.request().url()).searchParams.has("reference") ? { lead: who } : { ...list, leads: [who] } }));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view } }));
}

/** The family's card in Leads: one line about their gallery and Open gallery (owner, Dec 19). */
async function openCard(page: Page, view: ClientGalleryView, who: Lead = lead) {
  await fakeServer(page, view, who);
  await page.goto("/admin/leads");
  await page.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: "Gallery & review" }).click();
}

/** The family's gallery screen (owner, Dec 19): /admin/galleries/<reference>, from Galleries, To do or their card. */
async function openGallery(page: Page, view: ClientGalleryView, who: Lead = lead) {
  await fakeServer(page, view, who);
  await page.goto(`/admin/galleries/${who.reference}`);
}
/** Next: the step to do now, opened up in the list. */
const next = (page: Page) => page.getByRole("region", { name: /^Next: / });
/** Every step of their gallery, one per line (owner, Dec 20). */
const steps = (page: Page) => page.getByRole("list", { name: "Their gallery, step by step" });
/** The one Send button on top, and the sheet it opens: what, how, and one button that does it all (owner, Dec 20). */
const sendButton = (page: Page) => page.getByRole("button", { name: /^Send to No/ });
async function openSend(page: Page, what?: RegExp) {
  await sendButton(page).click();
  const sheet = page.getByRole("dialog", { name: "Send to No" });
  if (what) await sheet.getByRole("radio", { name: what }).check();
  return sheet;
}
/** A folded part of the screen: Their picks, Cover, note and email, Settings. */
const fold = (page: Page, name: string) => page.locator("details").filter({ has: page.locator("summary").filter({ hasText: name }) });
const unfold = (page: Page, name: string) => page.locator("summary").filter({ hasText: name }).click();

test("the card: one line about their gallery and Open gallery; switch off = the Pixieset boxes stay (owner, Dec 19)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await openCard(page, made(false));
  await expect(page.getByText("Folder: Clients/Baby Mateo. The client gallery is off (Settings).")).toBeVisible();
  // today's Pixieset fields stay while the switch is off
  await expect(page.getByLabel("Pixieset sneak peek link")).toBeVisible();
  await expect(page.getByText("1 · Sneak peek")).toHaveCount(0);

  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `IMG_000${n}.jpg`, sent: true, extra: false }));
  await openCard(page, made(true, 36, gallery({ stage: "editing", picksSentAt: "2026-12-04T15:00:00.000Z", picks })));
  await expect(page.getByText(/^Editing · due Dec 9 \(/)).toBeVisible();
  await expect(page.getByLabel("Pixieset sneak peek link")).toHaveCount(0);
  const open = page.getByRole("link", { name: "Open gallery" });
  await expect(open).toHaveAttribute("href", `/admin/galleries/${lead.reference}`);
  await open.click();
  await expect(page).toHaveURL(new RegExp(`/admin/galleries/${lead.reference}$`));
  await expect(page.getByRole("heading", { name: "No Deposit Family", level: 1 })).toBeVisible();
  await expect(page.getByText("No Deposit Family · Little Moments · Shoot", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Their card in Leads" })).toHaveAttribute("href", `/admin/leads?lead=${lead.reference}&tab=all`);
  await expect(page.getByRole("link", { name: "← All galleries" })).toHaveAttribute("href", "/admin/galleries");
});

test("their gallery screen with the switch off: their folders, no Next", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await openGallery(page, made(false));
  await expect(page.getByText("✓ Made when the booking was confirmed.", { exact: false })).toBeVisible();
  await expect(page.getByText("OneDrive › Tiny Humans/Clients/Baby Mateo")).toBeVisible();
  await expect(page.getByRole("list", { name: "Folders inside Baby Mateo" })).toContainText("Sneak peek36 photos");
  await expect(page.getByRole("link", { name: "Open in OneDrive" })).toHaveAttribute("href", "https://onedrive.example/Baby%20Mateo");
  await expect(page.getByText("The client gallery is off, so their gallery isn't here.", { exact: false })).toBeVisible();
  await expect(next(page)).toHaveCount(0);
});

test("switch on: Next is Send the sneak peek with its photo count, and Change folder links Baby David's folder", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const folders: ClientFolderChoice[] = [{ id: "A1", name: "Baby Ana" }, { id: "D1", name: "Baby David" }];
  const linked: ClientGalleryView = { ...made(true), folder: { ...made(true).folder, state: "linked", name: "Baby David", peek: { webUrl: null, count: 1 } } };
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/folders", (route) => route.fulfill({ json: { folders } }));
  await page.route("**/api/admin/client-gallery", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { view: linked } });
  });
  await openGallery(page, made(true));
  await expect(next(page)).toHaveAccessibleName("Next: Send the sneak peek");
  await expect(next(page)).toContainText("36 photos in Sneak peek. They choose 20.");
  await expect(page.getByRole("link", { name: "Open Sneak peek" })).toHaveAttribute("href", "https://onedrive.example/Baby%20Mateo/Sneak%20peek");
  await expect(sendButton(page)).toHaveText("Send to No · 1 ready");
  await expect(steps(page).getByRole("listitem")).toHaveCount(3);
  await unfold(page, "Folders");
  await page.getByRole("button", { name: "Change folder" }).click();
  const picker = page.getByRole("radiogroup", { name: "Their folder in Tiny Humans/Clients" });
  await expect(picker.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Use this folder" })).toBeDisabled();
  await picker.getByLabel("Baby David").check();
  await page.getByRole("button", { name: "Use this folder" }).click();
  await expect(page.getByRole("status")).toHaveText("Folder linked. Sneak peek and Finished pictures are inside it.");
  await expect(page.getByText("✓ Linked to a folder in OneDrive.", { exact: false })).toBeVisible();
  await expect(next(page)).toContainText("1 photo in Sneak peek.");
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
  await openGallery(page, failed);
  await expect(page.getByText("Folder not made yet.")).toBeVisible();
  await expect(page.getByText("Files.ReadWrite.All", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Make it now" }).click();
  // (Next's route announcer is an empty alert too)
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't reach OneDrive." })).toBeVisible();
  await page.getByRole("button", { name: "Make it now" }).click();
  await expect(page.getByRole("status")).toHaveText("Folder made, with Sneak peek and Finished pictures inside.");
  await expect(page.getByText("✓ Made when the booking was confirmed.", { exact: false })).toBeVisible();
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

test("switch on: the number they can choose (Settings), then Email the sneak peek from Next", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const sent: unknown[] = [];
  const after = { ...lead.after!, sessionDone: { status: "sent" as const, at: "2026-12-03T17:00:00.000Z", error: null } };
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string; value?: number };
    sent.push(body);
    if (body.action === "limit") return route.fulfill({ json: { view: made(true, 36, gallery({ limit: { owner: 25, bundle: 20, extras: 0, total: 25, full: false, fullBought: false } })), lead } });
    return route.fulfill({ json: { view: made(true, 36, gallery({ stage: "peek", sneakPeekSentAt: "2026-12-03T17:00:00.000Z", limit: { owner: 25, bundle: 20, extras: 0, total: 25, full: false, fullBought: false } })), lead: { ...lead, after, gallery: { stage: "peek" as const, picksAt: null } } } });
  });
  await openGallery(page, made(true));
  await unfold(page, "Settings");
  await expect(page.getByText("Their bundle's 20.", { exact: false })).toBeVisible();
  await page.getByLabel("Photos they can choose").fill("25");
  // a number typed but not saved: the sneak peek waits for it
  let sheet = await openSend(page);
  await expect(sheet.getByRole("radio", { name: /^Sneak peek/ })).toBeDisabled();
  await expect(sheet).toContainText("Save the number in Settings first.");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Save the number" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved: they can choose 25.");
  sheet = await openSend(page);
  await expect(sheet.getByRole("radio", { name: /^Sneak peek/ })).toBeChecked();
  await expect(sheet.getByRole("checkbox", { name: "Email" })).toBeDisabled();
  await expect(sheet.getByRole("listitem")).toHaveText(['Email them the sneak peek: "choose your 25 favorites"', "In English, with a button to their gallery"]);
  await sheet.getByRole("button", { name: "Email the sneak peek" }).click();
  await expect(next(page)).toHaveAccessibleName("Next: Waiting for their picks");
  await expect(next(page)).toContainText("None of 25 chosen yet. Sneak peek emailed Dec 3, 2026.");
  await expect(steps(page)).toContainText("Sneak peekSent Dec 3, 2026");
  expect(sent).toEqual([{ reference: lead.reference, action: "limit", value: 25 }, { reference: lead.reference, action: "sneak-peek" }]);
});

test("their picks: Next while editing, the thumbnails, copied into Their picks, Copy again and Reopen sneak peek", async ({ page }, testInfo) => {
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
  await openGallery(page, made(true, 36, editing));
  // picks in: Next is editing them, with the delivery day and Add to calendar
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 3 picks");
  await expect(next(page)).toContainText("Deliver by Dec 9.");
  await expect(steps(page)).toContainText("Their picks3 in, Dec 4, 2026");
  await expect(page.getByRole("link", { name: "Add the delivery to your calendar" })).toHaveAttribute("href", `/api/admin/todos/calendar?reference=${lead.reference}`);
  await expect(next(page).getByRole("link", { name: "Open Their picks" })).toHaveAttribute("href", "https://onedrive.example/picks");
  // picked the wrong ones (owner, Dec 18; one box Dec 19): Reopen sneak peek while editing, Change their picks first
  await unfold(page, "Reopen sneak peek");
  const box = fold(page, "Reopen sneak peek");
  await expect(box.getByRole("radio", { name: "Change their picks" })).toBeChecked();
  await expect(box.getByText("They start over and send them again. The new ones go into “Their picks updated”.")).toBeVisible();
  await expect(box.getByRole("button", { name: "Reopen sneak peek" })).toBeEnabled();
  await unfold(page, "Their picks");
  await expect(page.getByText("3 of 3 chosen, sent Dec 4, 2026")).toBeVisible();
  await expect(page.getByRole("button", { name: "See IMG_0001.jpg big" })).toBeVisible();
  await expect(page.getByText("2 of 3 copied into Their picks so far.")).toBeVisible();
  await page.getByRole("button", { name: "Copy again" }).click();
  await expect(page.getByText("✓ Copied into Their picks.")).toBeVisible();
  await box.getByRole("button", { name: "Reopen sneak peek" }).click();
  await expect(page.getByRole("status")).toHaveText("Sneak peek reopened: they can change their picks and send them again.");
  // then the text, in their language: Messages opens with it
  expect(await smsBody(box.getByRole("link", { name: "Text them" }))).toBe("Hi No! Your sneak peek is open again, so you can change your picks: https://www.tinyhumans.photography/gallery Tiny Humans");
  await box.getByRole("button", { name: "Done" }).click();
  // choosing again: nothing to reopen until they send
  await expect(next(page)).toHaveAccessibleName("Next: Waiting for their picks");
  await expect(fold(page, "Reopen sneak peek")).toHaveCount(0);
  expect(sent).toEqual(["copy", "unlock"]);

  // they chose again (owner, Dec 14): the screen names the new folder and says the older one can go
  await openGallery(page, made(true, 36, { ...editing, picksFolder: { name: "Their picks updated", webUrl: "https://onedrive.example/updated", count: 3, again: "2026-12-14T15:00:00.000Z" } }));
  await unfold(page, "Their picks");
  await expect(page.getByText("✓ Copied into Their picks updated.")).toBeVisible();
  await expect(page.getByText("They chose again on Dec 14, 2026. These are the new ones: you can trash the older picks folder in OneDrive.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Their picks updated" })).toHaveAttribute("href", "https://onedrive.example/updated");
});

test("their picks open big while they're still choosing: the file number, sent or not, Next through all of them (owner, Dec 27)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "iphone-safari", "A phone and a computer cover the owner area");
  const picks = Array.from({ length: 14 }, (_, i) => ({ id: `P${i + 1}`, name: `DSC0${1001 + i}.ARW`, sent: false, extra: false, bw: i === 1 }));
  const asked: string[] = [];
  let hold = Promise.resolve();
  await page.route("**/api/admin/client-gallery/photo/**", async (route) => {
    const url = new URL(route.request().url());
    asked.push(`${url.pathname.split("/").at(-1)}${url.search}`);
    if (url.pathname.endsWith("/P3") && url.searchParams.has("big")) await hold;
    if (url.pathname.endsWith("/P14") && url.searchParams.has("big")) return route.fulfill({ status: 502, json: { error: "no" } });
    return route.fulfill({ path: "public/portfolio/basket-nap.jpg" });
  });
  let release = () => {};
  hold = new Promise<void>((r) => (release = r));
  await openGallery(page, made(true, 36, gallery({ stage: "peek", picks, limit: { owner: null, bundle: 20, extras: 0, total: 20, full: false, fullBought: false } })));
  const thumbs = next(page).getByRole("button", { name: /^See .* big$/ });
  await expect(thumbs).toHaveCount(12);
  await next(page).getByRole("button", { name: "+2 more" }).click();
  await expect(thumbs).toHaveCount(14);

  await next(page).getByRole("button", { name: "See DSC01002.ARW big" }).click();
  const big = page.getByRole("dialog", { name: "DSC01002.ARW" });
  await expect(big.getByRole("img", { name: "DSC01002.ARW" })).toBeVisible();
  await expect(big).toContainText("2 of 14");
  await expect(big).toContainText("In black and white · Not sent yet, they can still change it");
  expect(asked).toContain("P2?raw=1&big=1");
  // the next photo is still loading: its name shows, the one before doesn't stay on screen with it
  await big.getByRole("button", { name: "Next →" }).click();
  const third = page.getByRole("dialog", { name: "DSC01003.ARW" });
  await expect(third.getByRole("status")).toHaveText("Loading…");
  release();
  await expect(third.getByRole("status")).toHaveCount(0);
  await expect(third.getByRole("img", { name: "DSC01003.ARW" })).toBeVisible();
  // Previous from the first goes to the last, which can't load
  for (let i = 0; i < 3; i++) await page.getByRole("dialog").getByRole("button", { name: "← Previous" }).click();
  await expect(page.getByRole("dialog", { name: "DSC01014.ARW" }).getByRole("status")).toHaveText("Couldn't load this photo. Close it and tap it again.");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Their picks: Download their picks, straight from OneDrive into one zip, no OneDrive needed (owner, Dec 18)", async ({ page }, testInfo) => {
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
  await openGallery(page, made(true, 36, editing));
  await unfold(page, "Their picks");
  // only the ones they sent
  await page.getByRole("button", { name: "Download their picks (2)" }).click();
  await expect(page.getByRole("status")).toHaveText("✓ 2 photos downloaded.");
  expect(asked).toEqual([{ reference: lead.reference, itemIds: ["P1", "P2"] }]);
  const zip = await page.evaluate(() => (window as unknown as { savedZip: { name: string; bytes: number } }).savedZip);
  expect(zip.name).toBe("Baby Mateo - Their picks.zip");
  expect(zip.bytes).toBeGreaterThan(2 * "raw bytes".length);
  // nothing sent yet: no button
  await openGallery(page, made(true, 36, gallery({ stage: "peek", picks: picks.map((p) => ({ ...p, sent: false })), limit: editing.limit })));
  await unfold(page, "Their picks");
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
  await openGallery(page, made(true, 36, done));
  // delivered, nothing left to do: no step is open
  await expect(next(page)).toHaveCount(0);
  await expect(steps(page)).toContainText("DeliveredDec 4, 2026");
  await expect(steps(page)).toContainText("Open untilMar 4, 2027, then Clean up");
  // delivered: more photos only, never Change their picks (it would hide their finished photos)
  await unfold(page, "Reopen sneak peek");
  const box = fold(page, "Reopen sneak peek");
  await expect(box.getByRole("radio", { name: "Change their picks" })).toHaveCount(0);
  await expect(box.getByText("For more photos: their finished photos stay, and what they choose is a new round, the ones to edit.")).toBeVisible();
  // they pay on the site: just the text with their extras page, nothing changes yet
  await box.getByRole("radio", { name: "They pay on the site" }).check();
  await expect(box.getByLabel("How many more?")).toHaveCount(0);
  expect(await smsBody(box.getByRole("link", { name: "Text them the extras page" }))).toMatch(/^Hi No! Want more photos from your session\? Add them here: https:\/\/www\.tinyhumans\.photography\/extras\?b=TH&s=x /);
  // already paid, or free: how many, then it opens now
  await box.getByRole("radio", { name: "Already paid, or free" }).check();
  const how = box.getByLabel("How many more?");
  await expect(how).toHaveValue("1");
  await how.fill("");
  await expect(box.getByRole("button", { name: "Reopen sneak peek" })).toBeDisabled();
  await how.fill("2");
  await expect(box.getByText("Then you text them, in their language. Their sneak peek keeps the watermark.")).toBeVisible();
  await box.getByRole("button", { name: "Reopen sneak peek" }).click();
  await expect(page.getByRole("status")).toHaveText("Sneak peek reopened: their gallery lets them choose 2 more photos.");
  expect(sent).toEqual([{ action: "reopen-more", count: 2 }]);
  expect(await smsBody(box.getByRole("link", { name: "Text them" }))).toBe("Hi No! You can choose 2 more photos from your sneak peek: https://www.tinyhumans.photography/gallery Tiny Humans");
  // still delivered: nothing hid; their 2 more are a step now
  await expect(steps(page)).toContainText("DeliveredDec 4, 2026");
  await expect(next(page)).toHaveAccessibleName("Next: Waiting for them to choose 2 more");
});

test("folders and rounds: Sneak peek, Their picks › Round 1 and Round 2, Finished pictures, no numbers in their names; each round to edit or done (owner, Dec 19 and 26)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `DSC0000${n}.ARW`, sent: true, extra: false, late: n === 3 }));
  const limit = { owner: 3, bundle: 2, extras: 0, total: 3, full: false, fullBought: false };
  const fin = { count: 2, webUrl: "https://onedrive.example/finished", photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-12-04T18:00:00.000Z", closesAt: "2027-03-04T18:00:00.000Z", extrasReadyAt: null, pending: 1 };
  const rounds = [
    { n: 1, photos: 2, sentAt: "2026-12-03T15:00:00.000Z", done: true, changed: true },
    { n: 2, photos: 1, sentAt: "2026-12-06T15:00:00.000Z", done: false, changed: false },
  ];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await openGallery(
    page,
    made(true, 36, {
      ...gallery({ stage: "final", picksSentAt: "2026-12-02T15:00:00.000Z", picks, limit, final: fin, picksFolder: { name: "Round 1", webUrl: "https://onedrive.example/r1", count: 2, again: "2026-12-03T15:00:00.000Z" }, newPicksFolder: { name: "Round 2", webUrl: "https://onedrive.example/r2", count: 1 } }),
      roundFolders: true,
      rounds,
    }),
  );
  await unfold(page, "Folders");
  await expect(page.getByRole("list", { name: "Folders inside Baby Mateo" }).getByRole("listitem")).toHaveText([/^Sneak peek/, /^Their picks › Round 12 photos/, /^Their picks › Round 21 photo/, /^Finished pictures2 photos/]);
  await expect(next(page).getByRole("link", { name: "Open Round 2" })).toHaveAttribute("href", "https://onedrive.example/r2");
  await unfold(page, "Their picks");
  await expect(fold(page, "Their picks").locator("summary")).toContainText("3 of 3 chosen, sent Dec 2, 2026 · 2 rounds");
  const list = page.getByRole("region", { name: "Rounds" }).getByRole("listitem");
  await expect(list).toHaveText(["Round 1✓ Delivered2 photos · sent Dec 3, 2026 · they changed their picks", "Round 2To edit1 photo · sent Dec 6, 2026 · more photos after delivery"]);
  await expect(page.getByText("They chose again on Dec 3, 2026. These are the new ones: the old ones are in Round 1 (replaced), so nobody edits them.")).toBeVisible();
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
  await openGallery(page, at(2));
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 2 new picks");
  await expect(next(page)).toContainText("✓ 2 new picks since delivery, in New picks: those are the ones to edit.");
  await expect(next(page)).toContainText("Export the edited ones into Finished pictures, then tap Send to No on top.");
  await expect(sendButton(page)).toHaveText("Send to No · 1 ready");
  await expect(page.getByRole("link", { name: "Open New picks" })).toHaveAttribute("href", "https://onedrive.example/new");
  // both folders are listed, in order
  await unfold(page, "Folders");
  await expect(page.getByRole("list", { name: "Folders inside Baby Mateo" }).getByRole("listitem")).toHaveText([/^Sneak peek/, /^Their picks2 photos/, /^New picks2 photos/, /^Finished pictures2 photos/]);
  // Their picks has the first 2: nothing missing
  await unfold(page, "Their picks");
  await expect(page.getByRole("button", { name: "Copy again" })).toHaveCount(0);
  await openGallery(page, at(1));
  await expect(next(page)).toContainText("1 of 2 new picks copied into New picks so far.");
  await unfold(page, "Their picks");
  await expect(page.getByRole("button", { name: "Copy again" })).toBeVisible();
  // after "your extra photos are ready"
  await openGallery(page, at(2, 0));
  await expect(next(page)).toHaveCount(0);
  await expect(steps(page)).toContainText("DeliveredDec 4, 2026");
  await unfold(page, "Their picks");
  await expect(page.getByText("Their last new picks are in New picks.")).toBeVisible();
});

test("extra photos they bought: how many, which ones, and whether they're sent (owner, Dec 13)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  const limit = { owner: null, bundle: 20, extras: 5, total: 25, full: false, fullBought: false };
  const picks = (n: number, sent: number) => Array.from({ length: n }, (_, i) => ({ id: `P${i + 1}`, name: `IMG_${i + 1}.jpg`, sent: i < sent, extra: i >= 20 }));
  const at = (n: number, sent: number, copied: number) => made(true, 36, gallery({ stage: "editing", picksSentAt: "2026-12-04T15:00:00.000Z", limit, picks: picks(n, sent), picksFolder: { name: "Their picks", webUrl: "https://onedrive.example/picks", count: copied, again: null } }));
  const box = page.getByRole("group", { name: "Extra photos they bought" });

  await openGallery(page, at(20, 20, 20));
  await unfold(page, "Their picks");
  await expect(box).toContainText("They bought 5 extra photos");
  await expect(box).toContainText("They haven't chosen them yet (20 of 25 chosen so far).");
  await expect(box.getByRole("button", { name: /^See .* big$/ })).toHaveCount(0);

  await openGallery(page, at(23, 20, 20));
  await unfold(page, "Their picks");
  await expect(box).toContainText("3 of 5 chosen so far. They haven't pressed Send yet.");

  await openGallery(page, at(25, 25, 25));
  await unfold(page, "Their picks");
  await expect(box.getByRole("button", { name: /^See .* big$/ })).toHaveCount(5);
  await expect(box).toContainText("These are the ones (chosen after their first 20):");
  await expect(box).toContainText("IMG_21.jpg, IMG_22.jpg, IMG_23.jpg, IMG_24.jpg, IMG_25.jpg");
  await expect(box).toContainText("✓ Sent, and copied into Their picks with the rest.");
  await expect(page.getByText("+8 more")).toBeVisible();
});

test("Their picks in black and white: which ones, and what the ones past the free ones added (owner, Dec 20)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  const picks = (bw: number, sent: boolean) => Array.from({ length: 10 }, (_, i) => ({ id: `P${i + 1}`, name: `IMG_${i + 1}.jpg`, sent, extra: false, bw: i < bw }));
  const at = (bw: number, sent: boolean) => made(true, 36, gallery({ stage: sent ? "editing" : "peek", picksSentAt: sent ? "2026-12-04T15:00:00.000Z" : null, picks: picks(bw, sent) }));
  const box = page.getByRole("group", { name: "In black and white" });

  await openGallery(page, at(0, true));
  await unfold(page, "Their picks");
  await expect(box).toHaveCount(0);

  await openGallery(page, at(2, false));
  await unfold(page, "Their picks");
  await expect(box).toContainText("In black and white: 2");
  await expect(box).toContainText("IMG_1.jpg, IMG_2.jpg");
  await expect(box).toContainText("All free (3 come free). They haven't pressed Send yet.");

  await openGallery(page, at(5, true));
  await unfold(page, "Their picks");
  await expect(box.getByRole("button", { name: /^See .* big$/ })).toHaveCount(5);
  await expect(box).toContainText("2 past the 3 free: $10 added to their balance. Their copies in their picks folder say B&W in the name. They get each one in color and in black and white.");
});

test("Deliver: a black and white pick is two finished photos, in color and in black and white (owner, Dec 27)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  const picks = [1, 2, 3].map((n) => ({ id: `P${n}`, name: `IMG_${n}.jpg`, sent: true, extra: false, bw: n === 1 }));
  const at = (count: number) => {
    const photos = Array.from({ length: count }, (_, i) => ({ id: `F${i + 1}`, name: `IMG_${i + 1}.jpg` }));
    return made(true, 36, gallery({ stage: "editing", picksSentAt: "2026-12-04T15:00:00.000Z", picks, final: { count, webUrl: "https://onedrive.example/finished", photos, coverId: null, note: null, notePreset: null, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 } }));
  };
  await openGallery(page, at(3));
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 3 picks");
  await expect(next(page)).toContainText("Finished pictures: 3 of 4 (3 picks + 1 in black and white)");
  await expect(next(page)).toContainText("They picked 3, and 1 in black and white too; 3 are in Finished pictures. You can still deliver.");
  await openGallery(page, at(4));
  await expect(next(page)).toHaveAccessibleName("Next: Ready to deliver");
  await expect(next(page)).toContainText("Finished pictures: 4 of 4 (3 picks + 1 in black and white)");
});

test("Their picks: the portfolio question asked again in their gallery, and what they said (owner, Dec 13)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const at = "2026-12-13T15:00:00.000Z";
  let view = gallery({ stage: "editing", picksSentAt: at });
  await openGallery(page, made(true, 36, view));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36, view) } }));
  const line = page.getByText("Portfolio, asked again after they sent their picks:", { exact: false });
  const shows = async (secondAsk: AdminGalleryView["secondAsk"], text: string, stage: AdminGalleryView["stage"] = "editing") => {
    view = gallery({ stage, picksSentAt: at, secondAsk });
    await page.reload();
    await unfold(page, "Their picks");
    await expect(line).toContainText(text);
  };
  await unfold(page, "Their picks");
  await expect(page.getByText("None yet")).toBeVisible();
  await expect(line).toHaveCount(0);
  await shows({ answer: "waiting", at: null, where: null }, "no answer yet.");
  await shows({ answer: "waiting", at: null, where: null }, "they didn't answer, so their photos stay private.", "final");
  await shows({ answer: "declined", at, where: null }, "they said no, thanks (Dec 13, 2026). Their photos stay private.");
  await shows({ answer: "portfolio", at, where: "Website: Yes · Instagram: No" }, "they said yes (Dec 13, 2026)! Website: Yes · Instagram: No. Their new release is signed.");
  await shows({ answer: "faceless", at, where: null }, "they said yes, but without showing any faces (Dec 13, 2026). Their new release is signed.");
  await shows({ answer: "private", at, where: null }, "they signed to keep their photos private (Dec 13, 2026).");
});

test("Deliver from Next: Finished pictures, fewer than their picks warns, cover and note, deliver with the email, then extras ready", async ({ page }, testInfo) => {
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
  await openGallery(page, made(true, 36, editing));
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 3 picks");
  await expect(next(page)).toContainText("Finished pictures: 2 of 3");
  await expect(page.getByRole("link", { name: "Open Finished pictures" })).toHaveAttribute("href", "https://onedrive.example/finished");
  await expect(page.getByText("They picked 3; 2 are in Finished pictures. You can still deliver.")).toBeVisible();
  await expect(next(page).getByText("Balance: not paid yet ($149). They can look now; downloads unlock when they pay.", { exact: false })).toBeVisible();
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
  // Send: their finished photos, by email; it says what it will do first
  let sheet = await openSend(page);
  await expect(sheet.getByRole("radio", { name: /^Their finished photos/ })).toBeChecked();
  await expect(sheet).toContainText("2 of 3 in Finished pictures");
  await expect(sheet.getByRole("checkbox", { name: "Email" })).toBeChecked();
  await expect(sheet.getByRole("checkbox", { name: "Text too" })).not.toBeChecked();
  await expect(sheet.getByRole("listitem")).toHaveText(["Open their gallery with the 2 finished photos", "Email them their gallery, in English", "Keep it open 30 days, with a reminder email 7 days before it closes"]);
  await sheet.getByRole("button", { name: "Deliver to No" }).click();
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 1 new pick");
  await expect(steps(page)).toContainText("DeliveredDec 4, 2026, emailed");
  // the extra photo they sent: edit it, then Send
  sheet = await openSend(page);
  await expect(sheet.getByRole("radio", { name: /^1 extra photo/ })).toBeChecked();
  await sheet.getByRole("button", { name: "Send the extra photos" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent: their extra photos are ready.");
  await expect(next(page)).toHaveCount(0);
  expect(sent).toEqual([{ reference: lead.reference, action: "deliver", email: true, cover: "F2", note: "Enjoy!" }, { reference: lead.reference, action: "extras-ready", email: true }]);
});

test("Delivered: after the gallery email went out, Send the gallery email again in the language picked", async ({ page }, testInfo) => {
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
  await openGallery(page, done, emailed("2026-12-09T02:07:00.000Z"));
  let sheet = await openSend(page, /^Their gallery link/);
  await expect(sheet).toContainText("Gallery email sent Dec 8, 2026");
  // a text to start with; Email sends the gallery email again, in English or Spanish
  await expect(sheet.getByRole("checkbox", { name: "Text" })).toBeChecked();
  await sheet.getByRole("checkbox", { name: "Email" }).check();
  await sheet.getByRole("checkbox", { name: "Text" }).uncheck();
  await expect(sheet.getByRole("radio", { name: "English" })).toBeChecked();
  await sheet.getByRole("radio", { name: "Spanish" }).check();
  await expect(sheet.getByRole("listitem")).toHaveText(["Send the gallery email again, to family@example.com"]);
  await sheet.getByRole("button", { name: "Send the email again" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent again to family@example.com, in Spanish. Ask them to check Spam and Promotions too.");
  sheet = await openSend(page, /^Their gallery link/);
  await expect(sheet).toContainText("Gallery email sent Dec 11, 2026");
  expect(sent).toEqual([{ reference: lead.reference, action: "email-gallery-again", locale: "es" }]);
});

test("Delivered: tap a step that's done to see what happened in it, back to Next; and Ask for a review (owner, Dec 19)", async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const picks = [1, 2].map((n) => ({ id: `P${n}`, name: `DSC0000${n}.ARW`, sent: true, extra: false }));
  const limit = { owner: null, bundle: 2, extras: 0, total: 2, full: false, fullBought: false };
  const fin = { count: 2, webUrl: "https://onedrive.example/finished", photos: [{ id: "F1", name: "DSC00001.jpg" }, { id: "F2", name: "DSC00002.jpg" }], coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-12-05T18:00:00.000Z", closesAt: "2027-03-05T18:00:00.000Z", extrasReadyAt: null, pending: 0 };
  const both = "Hi No! Your finished photos are ready: https://www.tinyhumans.photography/gallery … https://www.tinyhumans.photography/review?b=TH&s=x Thank you! Tiny Humans";
  const done = made(true, 36, gallery({ stage: "final", limit, picks, link: { ...gallery().link, withReview: both }, sneakPeekSentAt: "2026-12-01T15:00:00.000Z", picksSentAt: "2026-12-03T15:00:00.000Z", picksFolder: { name: "Their picks", webUrl: "https://onedrive.example/picks", count: 2, again: null }, final: fin, rounds: [{ n: 1, photos: 2, sentAt: "2026-12-03T15:00:00.000Z", done: true, changed: false }] }));
  const url = "https://www.tinyhumans.photography/review?b=TH&s=x";
  const delivered: Lead = { ...lead, after: { ...lead.after!, gallery: { status: "sent", at: fin.deliveredAt, error: null }, reviewAsk: { url, sms: `Hi No! It would help us reach more families: ${url} Tiny Humans`, withGallery: null } }, gallery: { stage: "final", picksAt: "2026-12-03T15:00:00.000Z" } };
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await openGallery(page, done, delivered);
  // delivered, nothing to edit: the review is the step now
  await expect(next(page)).toHaveAccessibleName("Next: Ask for a review");
  await expect(next(page)).toContainText("For one text with their gallery and review link, tap Send to No on top.");
  // Sneak peek is done: it opens what happened in it, right under it
  await steps(page).getByRole("button", { name: /^Sneak peek/ }).click();
  const peeked = page.getByRole("region", { name: "Sneak peek: Sent Dec 1, 2026" });
  await expect(peeked).toContainText("36 photos in Sneak peek. They could choose 2.");
  await expect(peeked.getByRole("link", { name: "Open Sneak peek" })).toHaveAttribute("href", "https://onedrive.example/Baby%20Mateo/Sneak%20peek");
  await expect(steps(page).getByRole("button", { name: /^Sneak peek/ })).toHaveAttribute("aria-expanded", "true");
  // Their picks: their photos, the download and their folder (one open at a time)
  await steps(page).getByRole("button", { name: /^Their picks/ }).click();
  await expect(peeked).toHaveCount(0);
  const picked = page.getByRole("region", { name: "Their picks: 2 in, Dec 3, 2026" });
  await expect(picked).toContainText("2 photos sent.");
  await expect(picked.getByRole("button", { name: /^See .* big$/ })).toHaveCount(2);
  await expect(picked.getByRole("button", { name: /Download their picks/ })).toBeVisible();
  await expect(picked.getByRole("link", { name: "Open Their picks" })).toHaveAttribute("href", "https://onedrive.example/picks");
  // Delivered: when, and the finished photos
  await steps(page).getByRole("button", { name: /^Delivered/ }).click();
  const shown = page.getByRole("region", { name: "Delivered: Dec 5, 2026, emailed" });
  await expect(shown).toContainText("Their picks came in Dec 3, 2026. 2 photos in Finished pictures.");
  await shown.getByRole("button", { name: "Close" }).click();
  await expect(shown).toHaveCount(0);
  await expect(next(page)).toBeVisible();
  // one text with both links (owner, Dec 19), from Send
  const sheet = await openSend(page, /^Gallery and review link/);
  expect(await smsBody(sheet.getByRole("link", { name: "Text No" }))).toBe(both);
  await sheet.getByRole("button", { name: "Copy review link" }).click();
  await expect(page.getByRole("status")).toHaveText("Review link copied.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
});

test("a private review: they told the owner it's OK, so the owner puts it on the website (owner, Dec 27)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "iphone-safari", "A phone and a computer cover the owner area");
  const review = { rating: 5, body: "So patient with our baby!", displayName: "No E.", consentPublic: false, ownerOkAt: null, askOk: "Hi No! Is it OK if we share it?", approved: false, at: "2026-12-26T15:00:00.000Z" };
  const withReview = (over: object): Lead => ({ ...lead, after: { ...lead.after!, review: { ...review, ...over } } });
  const sent: unknown[] = [];
  await openCard(page, made(true, 36), withReview({}));
  await page.route("**/api/admin/leads/review", async (route) => {
    sent.push(route.request().postDataJSON());
    const saved = withReview({ consentPublic: true, askOk: null, ownerOkAt: "2026-12-27T15:00:00.000Z", approved: true });
    // the list, loaded again after a save, has it too
    await page.route("**/api/admin/leads?*", (again) => again.fulfill({ json: { ...list, leads: [saved] } }));
    return route.fulfill({ json: { lead: saved } });
  });
  await expect(page.getByText("Private: they didn't tick the box to show it on the website")).toBeVisible();
  const put = page.getByRole("button", { name: "Put it on the website" });
  const box = page.getByRole("alertdialog", { name: "Did No say it's OK?" });
  // nothing is saved until the owner says the family told them yes
  await put.click();
  await expect(box).toContainText("Only put it on the website if they told you yes. It shows their words with the name “No E.”.");
  expect(await smsBody(box.getByRole("link", { name: "Text them to ask" }))).toBe(review.askOk);
  await box.getByRole("button", { name: "Cancel" }).click();
  await expect(box).toHaveCount(0);
  expect(sent).toEqual([]);
  await put.click();
  await box.getByRole("button", { name: "Yes, they told me" }).click();
  await expect(page.getByText(/OK to show on the website \(they told you, Dec 27.*\) · Picked for the website/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Don't use on the website" })).toBeVisible();
  await expect(put).toHaveCount(0);
  expect(sent).toEqual([{ reference: lead.reference, approved: true, saidOk: true }]);
});

test("their card in Leads: Text gallery and review once their gallery is delivered, next to Text review link (owner, Dec 19)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const url = "https://www.tinyhumans.photography/review?b=TH&s=x";
  const both = `Hi No! Your finished photos are ready: https://www.tinyhumans.photography/gallery … ${url} Thank you! Tiny Humans`;
  const asked = (withGallery: string | null): Lead => ({ ...lead, after: { ...lead.after!, reviewAsk: { url, sms: `Hi No! ${url}`, withGallery } } });
  await openCard(page, made(true), asked(both));
  expect(await smsBody(page.getByRole("link", { name: "Text gallery and review" }))).toBe(both);
  expect(await smsBody(page.getByRole("link", { name: "Text review link" }))).toBe(`Hi No! ${url}`);
  await expect(page.getByText("Text gallery and review sends their gallery link in the same text.", { exact: false })).toBeVisible();
  // not delivered yet (or closed): only the review link
  await openCard(page, made(true), asked(null));
  await expect(page.getByRole("link", { name: "Text review link" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Text gallery and review" })).toHaveCount(0);
});

test("before delivery, no review ask on their gallery screen; steps not reached yet can't be tapped", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const url = "https://www.tinyhumans.photography/review?b=TH&s=x";
  const asked: Lead = { ...lead, after: { ...lead.after!, reviewAsk: { url, sms: `Hi! ${url}`, withGallery: null } } };
  await openGallery(page, made(true, 36, gallery({ stage: "peek", sneakPeekSentAt: "2026-12-01T15:00:00.000Z" })), asked);
  await expect(next(page)).toHaveAccessibleName("Next: Waiting for their picks");
  // only the sneak peek (done) opens; the steps after it aren't there yet
  await expect(steps(page).locator("button[aria-expanded]")).toHaveCount(1);
  await expect(steps(page)).not.toContainText("Review");
  // nothing to send while they choose
  await expect(sendButton(page)).toHaveCount(0);
  await expect(page.getByText("Nothing to send: waiting for their picks.")).toBeVisible();
});

test("Deliver: drag a photo to change their order, See what they see, and their gallery link to copy or text (owner, Dec 17)", async ({ page, context }, testInfo) => {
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
  await openGallery(page, editing());
  await expect(next(page)).toHaveAccessibleName("Next: Ready to deliver");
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

  // their gallery as they'll get it, with the cover and note on the screen right now (not saved yet)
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
  await page.reload();
  const sheet = await openSend(page, /^Their gallery link/);
  const text = sheet.getByRole("link", { name: "Text No" });
  await expect(text).toHaveAttribute("href", /^sms:\+1\d{10}\?&body=Hi%20No!%20Your%20finished%20photos%20are%20ready%3A%20https%3A%2F%2Fwww\.tinyhumans\.photography%2Fgallery%20/);
  await sheet.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("status")).toHaveText("Link copied. Paste it in a text or email: they sign in with the email they booked with and get a code.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://www.tinyhumans.photography/gallery");
});

test("Settings: the watermark on the finished photos until they pay (on by default)", async ({ page }, testInfo) => {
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
  await openGallery(page, made(true, 36, editing));
  await unfold(page, "Settings");
  const mark = page.getByRole("checkbox", { name: "Watermark on the finished photos until they pay" });
  await expect(mark).toBeChecked();
  // the switch follows the server's answer (a controlled checkbox), so click rather than uncheck
  await mark.click();
  await expect(page.getByRole("status")).toHaveText("Watermark off: their photos show clean (downloads still wait until they pay).");
  await expect(mark).not.toBeChecked();
  expect(sent).toEqual([{ reference: lead.reference, action: "final-watermark", on: false }]);
});

test("Settings: ask them to pay before their photos open big, on until they pay or the owner turns it off (owner, Dec 26)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const waiting = gallery({ stage: "peek" });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { on: boolean };
    sent.push(body);
    return route.fulfill({ json: { view: made(true, 36, { ...waiting, payFirst: body.on }), lead } });
  });
  await openGallery(page, made(true, 36, waiting));
  await unfold(page, "Settings");
  const ask = page.getByRole("checkbox", { name: "Ask them to pay before their photos open big" });
  await expect(ask).toBeChecked();
  await expect(page.getByText("Paid by cash or Zelle? Turn this off.")).toBeVisible();
  await ask.click();
  await expect(page.getByRole("status")).toHaveText("Off: their photos open big and they can send their picks without paying.");
  await expect(ask).not.toBeChecked();
  expect(sent).toEqual([{ reference: lead.reference, action: "pay-first", on: false }]);
});

test("Settings: once they've paid, the watermark switch shows off and can't be turned on (owner, Dec 17)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const fin = { count: 1, webUrl: null, photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: null, note: null, notePreset: null, deliveredAt: null, closesAt: null, extrasReadyAt: null, pending: 0 };
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await openGallery(page, made(true, 36, gallery({ stage: "editing", finalWatermark: true, final: fin, balance: { dueCents: 14900, paid: true } })));
  await unfold(page, "Settings");
  const mark = page.getByRole("checkbox", { name: "Watermark on the finished photos until they pay" });
  await expect(mark).not.toBeChecked();
  await expect(mark).toBeDisabled();
  await expect(page.getByText("They've paid, so their photos show no watermark.")).toBeVisible();
});

test("a closed gallery (day 30): Next says when it closed, with no buttons but Open 30 more days", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const fin = (closesAt: string) => ({ count: 1, webUrl: null, photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-12-04T18:00:00.000Z", closesAt, extrasReadyAt: null, pending: 0 });
  // they chose all 20
  const chose = { picks: Array.from({ length: 20 }, (_, i) => ({ id: `P${i + 1}`, name: `DSC0${1000 + i}.ARW`, sent: true, extra: false })), picksSentAt: "2026-12-02T15:00:00.000Z" };
  const closed = gallery({ ...chose, stage: "closed", final: fin("2027-03-04T18:00:00.000Z") });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { view: made(true, 36, gallery({ ...chose, stage: "final", final: fin("2027-04-10T18:00:00.000Z") })), lead } });
  });
  await openGallery(page, made(true, 36, closed));
  await expect(next(page)).toHaveAccessibleName("Next: Gallery closed");
  await expect(page.getByText("Closed Mar 4, 2027. They see “This gallery is closed” and how to reach you.")).toBeVisible();
  // closed: nobody can choose more
  await expect(steps(page)).not.toContainText("More photos");
  await expect(page.getByRole("checkbox", { name: "Watermark on the finished photos until they pay" })).toHaveCount(0);
  // nothing to send to a closed gallery
  await expect(sendButton(page)).toHaveCount(0);
  await expect(page.getByText("Their gallery is closed.")).toBeVisible();
  await page.getByRole("button", { name: "Open 30 more days" }).click();
  await expect(page.getByRole("status")).toHaveText("Open again for 30 days: they can sign in again. Let them know with Send.");
  await expect(next(page)).toHaveCount(0);
  // one place for more days: the Open until step
  await steps(page).getByRole("button", { name: /^Open until/ }).click();
  const until = page.getByRole("region", { name: "Open until: Apr 10, 2027, then Clean up" });
  await expect(until).toContainText("Open until Apr 10, 2027. The reminder email goes out 7 days before.");
  await expect(until.getByRole("button", { name: "Add 30 days" })).toBeVisible();
  expect(sent).toEqual([{ reference: lead.reference, action: "more-days" }]);
});

test("a closed gallery: Clean up the folder asks first, then their folder keeps only Finished pictures (owner, Dec 19)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const fin = { count: 30, webUrl: null, photos: [{ id: "F1", name: "Mateo-1.jpg" }], coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-09-01T18:00:00.000Z", closesAt: "2026-11-30T18:00:00.000Z", extrasReadyAt: null, pending: 0 };
  const closed = (cleanup: AdminGalleryView["cleanup"]) => gallery({ stage: "closed", roundFolders: true, final: fin, cleanup });
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { view: made(true, 36, closed({ at: "2026-12-19T17:00:00.000Z", can: false })), lead } });
  });
  await openGallery(page, made(true, 36, closed({ at: null, can: true })));
  await expect(next(page)).toHaveAccessibleName("Next: Clean up their folder");
  await expect(next(page)).toContainText("Their sneak peek and picks aren't needed any more. Clean up the folder to keep only Finished pictures.");
  await unfold(page, "Folders");
  const folders = page.getByRole("list", { name: "Folders inside Baby Mateo" });
  await expect(folders).toContainText("Sneak peek");
  // it asks first; Cancel changes nothing
  await page.getByRole("button", { name: "Clean up the folder" }).click();
  const ask = page.getByRole("alertdialog", { name: "Clean up Baby Mateo?" });
  await expect(ask).toContainText("This moves Sneak peek and Their picks (every round) to OneDrive's Recycle bin, and keeps only Finished pictures.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toHaveCount(0);
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Clean up the folder" }).click();
  await page.getByRole("alertdialog", { name: "Clean up Baby Mateo?" }).getByRole("button", { name: "Move to Recycle bin" }).click();
  await expect(page.getByRole("status")).toHaveText("Cleaned up: their folder keeps only Finished pictures.");
  expect(sent).toEqual([{ reference: lead.reference, action: "clean-up" }]);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(next(page)).toHaveAccessibleName("Next: Gallery closed");
  await expect(next(page)).toContainText("✓ Folder cleaned up Dec 19, 2026: it keeps only Finished pictures.");
  await expect(page.getByRole("button", { name: "Clean up the folder" })).toHaveCount(0);
  await expect(folders).not.toContainText("Sneak peek");
  await expect(folders).toContainText("Finished pictures");
  await expect(fold(page, "Reopen sneak peek")).toHaveCount(0);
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

test("a test family: the Test family tag on their card, and Pretend they paid on their gallery", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const testLead: Lead = { ...lead, test: true };
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { on: boolean };
    sent.push(body);
    return route.fulfill({ json: { view: made(true, 36, gallery({ balance: { dueCents: body.on ? 0 : 14900, paid: body.on } })), lead: testLead } });
  });
  await openCard(page, made(true, 36), testLead);
  await expect(page.getByText("Test family", { exact: true }).first()).toBeVisible();
  await openGallery(page, made(true, 36), testLead);
  const paid = page.getByRole("checkbox", { name: "Pretend they paid" });
  await expect(paid).not.toBeChecked();
  await paid.click();
  await expect(page.getByRole("status")).toHaveText("Pretending they paid: downloads open and the logo comes off.");
  await expect(paid).toBeChecked();
  expect(sent).toEqual([{ reference: lead.reference, action: "test-paid", on: true }]);
});

test("a real family's gallery has no Pretend they paid", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await openGallery(page, made(true, 36));
  await expect(next(page)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Pretend they paid" })).toHaveCount(0);
});

test("a family whose sneak peek went out on Pixieset: their card keeps Pixieset; their gallery offers Deliver on the new site instead, and Back to Pixieset undoes it", async ({ page }, testInfo) => {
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
  const before = made(true, 0, gallery({ final: fin(null) }));
  // as today: they finish on Pixieset from their card
  await openCard(page, before, pixieset);
  await expect(page.getByText("Their sneak peek went out on Pixieset: finish there (below), or deliver on the new site from their gallery.")).toBeVisible();
  await expect(page.getByLabel("Final gallery link (optional)")).toBeVisible();

  await openGallery(page, before, pixieset);
  await expect(page.getByRole("heading", { name: "Finishing on Pixieset" })).toBeVisible();
  await expect(next(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change folder" })).toBeVisible();

  await page.getByRole("button", { name: "Deliver on the new site instead" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved. Export the edited photos into Finished pictures, then deliver here.");
  await expect(next(page)).toHaveAccessibleName("Next: Ready to deliver");
  await expect(page.getByText("Their sneak peek and picks were on Pixieset, so their gallery shows only the finished photos.")).toBeVisible();
  await expect(next(page)).toContainText("Finished pictures: 2 photos");
  await expect(steps(page)).toContainText("Sneak peekOn PixiesetTheir picksOn Pixieset");
  await expect(fold(page, "Their picks")).toHaveCount(0);

  await page.getByRole("button", { name: "Back to Pixieset" }).click();
  await expect(page.getByRole("status")).toHaveText("Back to Pixieset: its boxes are on their card in Leads.");
  await expect(page.getByRole("heading", { name: "Finishing on Pixieset" })).toBeVisible();

  await page.getByRole("button", { name: "Deliver on the new site instead" }).click();
  // deliver without telling them: Email off, no text
  const sheet = await openSend(page);
  await sheet.getByRole("checkbox", { name: "Email" }).uncheck();
  await expect(sheet.getByRole("listitem")).toHaveText(["Open their gallery with the 2 finished photos", "Nothing goes to them: you tell them yourself", "Keep it open 30 days, with a reminder email 7 days before it closes"]);
  await sheet.getByRole("button", { name: "Deliver to No" }).click();
  await expect(page.getByRole("status")).toHaveText("Delivered without an email: their gallery shows the finished photos.");
  await expect(steps(page)).toContainText("DeliveredDec 5, 2026");
  await expect(page.getByRole("button", { name: "Back to Pixieset" })).toHaveCount(0);
  expect(sent).toEqual([
    { reference: lead.reference, action: "final-only", on: true },
    { reference: lead.reference, action: "final-only", on: false },
    { reference: lead.reference, action: "final-only", on: true },
    { reference: lead.reference, action: "deliver", email: false, cover: "F1", note: "" },
  ]);
});

// Tiny Life at Home (owner, Dec 12): "Finalized video" in their folder, and what's in it in Next.
test("a family with a video: the folder is listed, and Next says if the video is in", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const webUrl = "https://onedrive.example/Baby%20Mateo/Finalized%20video";
  const final = { ...gallery().final, count: 2, photos: [{ id: "E1", name: "E1.jpg" }, { id: "E2", name: "E2.jpg" }] };
  let video: AdminGalleryView["video"] = { webUrl, files: [] };
  await openGallery(page, made(true, 36, gallery({ stage: "editing", final, video })));
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36, gallery({ stage: "editing", final, video })) } }));
  await unfold(page, "Folders");
  const folders = page.getByRole("list", { name: "Folders inside Baby Mateo" });
  await expect(folders.getByRole("listitem").filter({ hasText: "Finalized video" })).toContainText("0 videos");
  await expect(folders.getByRole("listitem").filter({ hasText: "Finalized video" }).getByRole("link", { name: "Open" })).toHaveAttribute("href", webUrl);
  await expect(next(page)).toContainText("Video: no video yet");
  await expect(page.getByText("Their video isn't in yet. You can still deliver.", { exact: false })).toBeVisible();
  await expect(sendButton(page)).toHaveText("Send to No · 1 ready");

  video = { webUrl, files: [{ name: "Mateo.mov", mp4: false }] };
  await page.reload();
  await expect(next(page)).toContainText("Video: 1 video found");
  await expect(page.getByText("Mateo.mov may not play on every phone. Export it as MP4 (H.264) and replace it.")).toBeVisible();

  // every other bundle: nothing about a video
  video = null;
  await page.reload();
  await unfold(page, "Folders");
  await expect(folders).toContainText("Finished pictures");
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
    if (body.action === "send-raw") now = { ...now, peekDownloads: true, raw: { ...now.raw, readyAt: "2026-12-15T20:00:00.000Z" } };
    return route.fulfill({ json: { view: made(true, 36, now), lead } });
  });
  await openGallery(page, made(true, 36, now));
  // the screen loads again after a send: it gets the state now
  await page.route("**/api/admin/client-gallery?*", (route) => route.fulfill({ json: { view: made(true, 36, now) } }));

  // nothing to deliver before the sneak peek, until it's a full edited gallery: then Deliver is ready right away
  await expect(next(page)).toHaveAccessibleName("Next: Send the sneak peek");
  await unfold(page, "Settings");
  const settings = fold(page, "Settings");
  const full = page.getByRole("checkbox", { name: "Full edited gallery (every photo, they don't choose)" });
  await expect(full).not.toBeChecked();
  await full.click();
  await expect(page.getByRole("status")).toHaveText("Full edited gallery: they don't choose. Export every edited photo into Finished pictures, then deliver.");
  await expect(full).toBeChecked();
  await expect(page.getByText("You can skip the sneak peek", { exact: false })).toBeVisible();
  await expect(next(page)).toHaveAccessibleName("Next: Ready to deliver");
  await expect(sendButton(page)).toHaveText("Send to No · 1 ready");
  await expect(steps(page)).toContainText("Their picksNot needed");

  const finalDl = page.getByRole("checkbox", { name: "Let them download the finished photos" });
  await expect(finalDl).toBeChecked();
  await finalDl.click();
  await expect(page.getByRole("status")).toHaveText("Downloads off: their gallery is view only, even after they pay.");
  await expect(finalDl).not.toBeChecked();
  await expect(settings.getByText(/^Balance: not paid yet \(.+\)\. They can look now\. The email adds/)).toBeVisible();

  // RAW files: off by default; on (given free), then Send tells them once their gallery is open
  const raw = page.getByRole("checkbox", { name: "Let them download the RAW files" });
  await expect(raw).not.toBeChecked();
  await expect(steps(page)).not.toContainText("RAW files");
  await raw.click();
  await expect(raw).toBeChecked();
  await expect(page.getByText("On: they can download every file in Sneak peek (36 files) from their gallery, once they pay.")).toBeVisible();
  await expect(steps(page)).toContainText("RAW filesDownloads on · Their gallery opens with the sneak peek.");
  let sheet = await openSend(page);
  await expect(sheet.getByRole("radio", { name: /^RAW files/ })).toBeDisabled();
  // a full gallery can still get a sneak peek first, from Send
  await sheet.getByRole("radio", { name: /^Sneak peek first/ }).check();
  await sheet.getByRole("button", { name: "Email the sneak peek" }).click();
  await expect(sendButton(page)).toHaveText("Send to No · 2 ready");
  sheet = await openSend(page, /^RAW files/);
  await expect(sheet.getByRole("listitem")).toHaveText(['Email them "your RAW files are ready", in English']);
  await sheet.getByRole("button", { name: "Send RAW files" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent: their RAW files are ready to download.");
  await expect(steps(page)).toContainText("RAW filesDownloads on · sent Dec 15, 2026");
  expect(sent).toEqual([
    { reference: lead.reference, action: "full-gallery", on: true },
    { reference: lead.reference, action: "final-downloads", on: false },
    { reference: lead.reference, action: "peek-downloads", on: true },
    { reference: lead.reference, action: "sneak-peek" },
    { reference: lead.reference, action: "send-raw", email: true },
  ]);
});

test("bought on the extras page: Full edited gallery stays on, and Settings says they bought the RAW files", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const bought = gallery({ stage: "peek", sneakPeekSentAt: "2026-12-03T17:00:00.000Z", limit: { owner: null, bundle: 20, extras: 0, total: 20, full: true, fullBought: true }, raw: { bought: true, readyAt: null } });
  await openGallery(page, made(true, 36, bought));
  await expect(next(page)).toHaveAccessibleName("Next: Edit every photo");
  await expect(next(page)).toContainText("They bought the full gallery: export every edited photo (JPG) into Finished pictures, then deliver.");
  await expect(steps(page)).toContainText("Their picksNot needed");
  // the RAW files they bought are a step, ready to send
  await expect(steps(page)).toContainText("RAW filesBought · ready to send");
  await expect(sendButton(page)).toHaveText("Send to No · 1 ready");
  await unfold(page, "Settings");
  const full = page.getByRole("checkbox", { name: "Full edited gallery (every photo, they don't choose)" });
  await expect(full).toBeChecked();
  await expect(full).toBeDisabled();
  await expect(page.getByText("They bought it on the extras page.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Let them download the RAW files" })).not.toBeChecked();
});

// One list with one Send button (owner, Dec 20): what they bought is its own step, and Send does the whole send.
const bought = (id: string, kind: "unedited_files" | "extra_photos" | "full_gallery", quantity: number, paidAt: string) => ({
  id,
  lines: [{ kind, quantity, unitCents: 1000, totalCents: 1000 * quantity, delivery: { amount: 2, unit: "days" as const } }],
  creditCents: 0,
  totalCents: 1000 * quantity,
  note: null,
  status: "paid" as const,
  createdAt: paidAt,
  paidAt,
  deliveredAt: null,
});
const extrasOf = (...orders: ReturnType<typeof bought>[]): Lead["extras"] => ({ link: "https://www.tinyhumans.photography/extras?b=TH&s=x", orders, paidCents: 0, sessionTotalCents: 14900, sessionPaidCents: 14900 });

test("bought after delivery: the RAW files and 5 extra photos are steps; Send turns RAW downloads on, emails, and opens the text (owner, Dec 20)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = Array.from({ length: 25 }, (_, i) => ({ id: `P${i + 1}`, name: `DSC0${1000 + i}.ARW`, sent: true, extra: i >= 20, late: i >= 20 }));
  const limit = { owner: null, bundle: 20, extras: 5, total: 25, full: false, fullBought: false };
  const fin = { count: 25, webUrl: "https://onedrive.example/finished", photos: [{ id: "F1", name: "DSC01000.jpg" }], coverId: "F1", note: null, notePreset: null, deliveredAt: "2026-12-04T18:00:00.000Z", closesAt: "2027-01-03T18:00:00.000Z", extrasReadyAt: null, pending: 5 };
  let now = gallery({ stage: "final", sneakPeekSentAt: "2026-12-01T15:00:00.000Z", picksSentAt: "2026-12-02T15:00:00.000Z", picks, limit, final: fin, raw: { bought: true, readyAt: null }, newPicksFolder: { name: "Round 2", webUrl: "https://onedrive.example/r2", count: 5 } });
  const who: Lead = { ...lead, extras: extrasOf(bought("O1", "unedited_files", 1, "2026-12-06T15:00:00.000Z"), bought("O2", "extra_photos", 5, "2026-12-06T15:00:00.000Z")) };
  const sent: unknown[] = [];
  await page.route("**/api/admin/client-gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg" }));
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as { action: string };
    sent.push(body);
    if (body.action === "send-raw") now = { ...now, peekDownloads: true, raw: { bought: true, readyAt: "2026-12-07T15:00:00.000Z" } };
    return route.fulfill({ json: { view: made(true, 36, now), lead: who } });
  });
  await openGallery(page, made(true, 36, now), who);
  // the quick one first: their RAW files, then the 5 new picks to edit
  await expect(next(page)).toHaveAccessibleName("Next: Send their RAW files");
  await expect(next(page)).toContainText("They bought the RAW files Dec 6, 2026.");
  await expect(steps(page)).toContainText("5 extra photos5 new picks to edit");
  await expect(sendButton(page)).toHaveText("Send to No · 2 ready");
  // RAW: one button turns their downloads on, emails them, and marks it delivered in Leads
  const sheet = await openSend(page, /^RAW files/);
  await sheet.getByRole("checkbox", { name: "Text too" }).check();
  await expect(sheet.getByRole("listitem")).toHaveText(["Turn on RAW downloads in their gallery", 'Email them "your RAW files are ready", in English', "Then you text them", "Mark the RAW files delivered on their card in Leads"]);
  await sheet.getByRole("button", { name: "Send RAW files" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent: their RAW files are ready to download." })).toBeVisible();
  const after = page.getByRole("status").filter({ hasText: "✓ RAW files sent. Now text No" });
  expect(await smsBody(after.getByRole("link", { name: "Text No" }))).toBe(now.link.raw);
  await after.getByRole("button", { name: "Done" }).click();
  await expect(after).toHaveCount(0);
  await expect(steps(page)).toContainText("RAW filesBought Dec 6, 2026 · sent Dec 7, 2026");
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 5 new picks");
  await expect(sendButton(page)).toHaveText("Send to No · 1 ready");
  expect(sent).toEqual([{ reference: lead.reference, action: "send-raw", email: true }]);
});

test("bought before delivery: the extra photos come with their gallery, as their own line", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = Array.from({ length: 25 }, (_, i) => ({ id: `P${i + 1}`, name: `DSC0${1000 + i}.ARW`, sent: true, extra: i >= 20 }));
  const limit = { owner: null, bundle: 20, extras: 5, total: 25, full: false, fullBought: false };
  const who: Lead = { ...lead, extras: extrasOf(bought("O1", "extra_photos", 5, "2026-12-02T12:00:00.000Z")) };
  await openGallery(page, made(true, 36, gallery({ stage: "editing", sneakPeekSentAt: "2026-12-01T15:00:00.000Z", picksSentAt: "2026-12-03T15:00:00.000Z", picks, limit })), who);
  await expect(steps(page)).toContainText("5 extra photosBought Dec 2, 2026 · comes with their gallery");
  await expect(next(page)).toHaveAccessibleName("Next: Edit their 25 picks");
  // no finished photos yet: Send says why it can't deliver
  const sheet = await openSend(page);
  await expect(sheet.getByRole("radio", { name: /^Their finished photos/ })).toBeDisabled();
  await expect(sheet).toContainText("Export the edited photos into Finished pictures first.");
});

// "Two parents" (owner, Dec 27): the second one gets the gallery on their own email; pick together, or split the photos
const daniel = (over: Partial<NonNullable<AdminGalleryView["second"]>> = {}): NonNullable<AdminGalleryView["second"]> => ({
  name: "Daniel Ruiz",
  email: "daniel@example.com",
  split: true,
  parents: { first: { name: "No", base: 10, number: 10, chosen: 10, sent: 10 }, second: { name: "Daniel", base: 10, number: 10, chosen: 4, sent: 0 } },
  canEmail: "peek",
  emailedAt: null,
  error: null,
  ...over,
});

test("Two parents: add the second one after the sneak peek went out, split the photos, and email them", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const before = gallery({ stage: "peek", sneakPeekSentAt: "2026-12-20T15:00:00.000Z" });
  await openGallery(page, made(true, 36, before));
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/admin/client-gallery", (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    if (body.email === lead.email) return route.fulfill({ status: 400, json: { error: "That's No's own email. The second parent needs a different one." } });
    const emailedAt = body.action === "second-email" ? "2026-12-27T15:00:00.000Z" : null;
    return route.fulfill({ json: { view: made(true, 36, { ...before, second: body.action === "second-remove" ? null : daniel({ parents: { first: { name: "No", base: 12, number: 12, chosen: 0, sent: 0 }, second: { name: "Daniel", base: 8, number: 8, chosen: 0, sent: 0 } }, emailedAt }) }), lead } });
  });
  await unfold(page, "Two parents");
  const box = fold(page, "Two parents");
  await box.getByRole("button", { name: "Add the second parent" }).click();
  await box.getByLabel("Second parent's name").fill("Daniel Ruiz");
  await box.getByLabel("Their email").fill(lead.email);
  await box.getByLabel("Split the photos").check();
  // half and half to start with
  await expect(box.getByLabel("Daniel chooses")).toHaveValue("10");
  await box.getByLabel("No chooses").fill("12");
  await expect(box).toContainText("22 photos in total: now they have 20, so saving changes their number to 22.");
  await box.getByLabel("Daniel chooses").fill("8");
  await expect(box).toContainText("20 photos in total, like now.");
  await box.getByRole("button", { name: "Add them" }).click();
  await expect(page.getByText("The second parent needs a different one.")).toBeVisible();
  await box.getByLabel("Their email").fill("daniel@example.com");
  await expect(page.getByText("The second parent needs a different one.")).toHaveCount(0);
  await box.getByRole("button", { name: "Add them" }).click();
  await expect(box).toContainText("Split: No chooses 12, Daniel chooses 8.");
  expect(sent.at(-1)).toEqual({ reference: lead.reference, action: "second-parent", name: "Daniel Ruiz", email: "daniel@example.com", split: { first: 12, second: 8 } });

  await box.getByRole("button", { name: "Email Daniel the sneak peek" }).click();
  await expect(page.getByText("Sent the sneak peek to daniel@example.com.")).toBeVisible();
  await expect(box).toContainText("✓ Last email to Daniel: Dec 27.");
  expect(sent.at(-1)).toEqual({ reference: lead.reference, action: "second-email" });

  await box.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("alertdialog", { name: "Remove Daniel?" }).getByRole("button", { name: "Remove Daniel" }).click();
  await expect(box.getByRole("button", { name: "Add the second parent" })).toBeVisible();
});

test("Two parents who split: who sent, whose picks are whose, and Start editing now without the other", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  const picks = [...Array.from({ length: 10 }, (_, i) => ({ id: `P${i}`, name: `IMG_${i}.jpg`, sent: true, extra: false, who: "first" as const })), ...[20, 21, 22, 23].map((n) => ({ id: `P${n}`, name: `IMG_${n}.jpg`, sent: false, extra: false, who: "second" as const }))];
  const half = gallery({ stage: "peek", sneakPeekSentAt: "2026-12-20T15:00:00.000Z", picks, second: daniel({ error: "send_failed" }) });
  await openGallery(page, made(true, 36, half));
  await expect(next(page)).toContainText("Waiting for Daniel's picks");
  await expect(next(page)).toContainText("No sent 10 · Daniel 4 of 10 chosen.");
  // their last email didn't go out: said on top, not only inside the fold
  await expect(page.getByText("The last email to Daniel (daniel@example.com) didn't go out.")).toBeVisible();
  await unfold(page, "Their picks");
  await expect(page.getByRole("group", { name: "No's picks" }).getByRole("button", { name: /^See .* big$/ })).toHaveCount(10);
  await expect(page.getByRole("group", { name: "Daniel's picks" })).toContainText("Daniel: 4 of 10, not sent yet");
  await unfold(page, "Settings");
  await expect(fold(page, "Settings")).toContainText("Photos they can choose: 20 (No 10, Daniel 10). Change them in Two parents.");
  await expect(page.getByLabel("Photos they can choose")).toHaveCount(0);
  let body: unknown;
  await page.route("**/api/admin/client-gallery", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: { view: made(true, 36, { ...half, stage: "editing", picksSentAt: "2026-12-27T15:00:00.000Z" }), lead } });
  });
  await next(page).getByRole("button", { name: "Start editing now" }).click();
  await expect(page.getByText("Editing: Daniel can still send theirs, and they go into the same folder.")).toBeVisible();
  expect(body).toEqual({ reference: lead.reference, action: "start-editing" });
});
