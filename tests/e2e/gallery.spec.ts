import { expect, test, type Page } from "@playwright/test";
import type { FamilyGallery, FamilyGalleryItem } from "@/lib/gallery/types";

// The family's gallery (brief 09, session 2): sign in with a code, choose with hearts up to the limit, send.
// The server is faked (no database in e2e); the photo URLs answer with one of the site's own sample pictures.
const item: FamilyGalleryItem = { id: "11111111-1111-4111-8111-111111111111", babyName: "Mateo", sessionDate: "2026-11-29", stage: "peek" };
const photos = [...Array.from({ length: 4 }, (_, i) => ({ id: `P${i + 1}`, section: null, name: `DSC0100${i + 1}` })), { id: "F1", section: "Family", name: "DSC01005" }, { id: "F2", section: "Family", name: "DSC01006" }];
const peek: FamilyGallery = { id: item.id, stage: "peek", closedOn: null, babyName: "Mateo", welcome: { name: "Mateo", family: false }, parentName: "Maria", sessionDate: "2026-11-29", bundleName: "Our Little Story", limit: 2, full: false, choosing: true, photos, sections: ["Family"], picks: [], sent: [], extras: null, due: null, portfolioUrl: null, final: null, originals: null, review: { url: "/review?b=TH-20261203-5925&s=signature", done: false } };

async function fakeServer(page: Page, galleries: FamilyGalleryItem[] = [item]) {
  const state = { signedIn: false, picks: [] as string[], limit: peek.limit, extras: null as FamilyGallery["extras"], portfolioUrl: null as string | null, sent: false, bodies: [] as unknown[] };
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => (state.signedIn ? route.fulfill({ json: { galleries } }) : route.fulfill({ status: 401, json: { error: "signed_out" } })));
  await page.route("**/api/gallery/code", (route) => {
    state.bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/gallery/login", (route) => {
    const { code } = route.request().postDataJSON() as { code: string };
    if (code !== "482913") return route.fulfill({ status: 400, json: { error: "wrong", left: 4 } });
    state.signedIn = true;
    return route.fulfill({ json: { galleries } });
  });
  await page.route("**/api/gallery/logout", (route) => ((state.signedIn = false), route.fulfill({ json: { ok: true } })));
  await page.route(`**/api/gallery/${item.id}?*`, (route) => route.fulfill({ json: { gallery: { ...peek, limit: state.limit, picks: state.picks, extras: state.extras } } }));
  await page.route(`**/api/gallery/${item.id}/picks`, (route) => {
    const { itemId, chosen } = route.request().postDataJSON() as { itemId: string; chosen: boolean };
    if (chosen && state.picks.length >= state.limit) return route.fulfill({ status: 409, json: { error: "full", limit: state.limit } });
    state.picks = chosen ? [...state.picks, itemId] : state.picks.filter((x) => x !== itemId);
    return route.fulfill({ json: { picks: state.picks, limit: state.limit } });
  });
  await page.route(`**/api/gallery/${item.id}/send?*`, (route) => {
    if (state.picks.length > state.limit) return route.fulfill({ status: 409, json: { error: "full", limit: state.limit } });
    state.sent = true;
    return route.fulfill({ json: { gallery: { ...peek, stage: "editing", choosing: false, picks: state.picks, sent: state.picks, portfolioUrl: state.portfolioUrl } } });
  });
  await page.route(`**/api/gallery/${item.id}/portfolio`, (route) => ((state.portfolioUrl = null), route.fulfill({ json: { ok: true } })));
  return state;
}

test("sign in with the emailed code, choose up to the limit with hearts, and send the picks", async ({ page }) => {
  const server = await fakeServer(page);
  await page.goto("/gallery");
  await expect(page.locator("#meta-pixel")).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("heading", { name: "Your baby's photos are waiting" })).toBeVisible();
  await page.getByLabel("Email").fill("maria@example.com");
  await page.getByRole("button", { name: "Send my code" }).click();
  await expect(page.getByText("If this email has a gallery, we sent a code to")).toBeVisible();
  expect(server.bodies).toEqual([{ email: "maria@example.com", locale: "en" }]);
  await page.getByLabel("Digit 1").fill("111111");
  await page.getByRole("button", { name: "Open my photos" }).click();
  // (Next's route announcer is an empty alert too)
  await expect(page.getByRole("alert").filter({ hasText: "That code doesn't match. 4 tries left." })).toBeVisible();
  // a pasted code fills every box
  await page.getByLabel("Digit 1").fill("482913");
  await expect(page.getByLabel("Digit 6")).toHaveValue("3");
  await page.getByRole("button", { name: "Open my photos" }).click();

  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  const wall = page.getByRole("list", { name: "Your photos" });
  await expect(wall.getByRole("listitem")).toHaveCount(6);
  // each photo's number under it, and on the full-screen photo (owner, Dec 18)
  await expect(wall.getByRole("listitem").first()).toContainText("DSC01001");
  await expect(wall.getByRole("listitem").last()).toContainText("DSC01006");
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  // right under the photo, above the heart (owner, Dec 18)
  const number = page.getByRole("dialog").getByText("DSC01002", { exact: true });
  await expect(number).toBeVisible();
  await expect.poll(() => page.getByRole("dialog").locator("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  const [photo, under, chooseBox] = await Promise.all([page.getByRole("dialog").locator("img").boundingBox(), number.boundingBox(), page.getByRole("dialog").getByRole("button", { name: "Choose", exact: true }).boundingBox()]);
  expect(under!.y).toBeGreaterThanOrEqual(photo!.y + photo!.height);
  expect(under!.y - (photo!.y + photo!.height)).toBeLessThan(24);
  expect(under!.y + under!.height).toBeLessThanOrEqual(chooseBox!.y);
  await expect(page.getByRole("dialog").getByText("Sneak peek · not edited yet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("0 of 2 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Choose 1", exact: true }).click();
  await page.getByRole("button", { name: "Choose 2", exact: true }).click();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Choose 3", exact: true }).click();
  await expect(page.getByText("You've chosen all 2. Unpick one to swap it.")).toBeVisible();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await page.getByRole("tab", { name: "Family" }).click();
  await expect(wall.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("tab", { name: "My picks (2)" }).click();
  await expect(wall.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("tab", { name: "All" }).click();

  // full screen (owner, Dec 4): "All photos" goes back; the heart under the photo chooses; arrows and Escape
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "Open photo 1" });
  await expect(viewer.getByText("1 / 6")).toBeVisible();
  const heart = viewer.getByRole("button", { name: "Chosen" });
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await heart.click();
  await expect(viewer.getByRole("button", { name: "Choose", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("1 of 2 chosen")).toBeVisible();
  await viewer.getByRole("button", { name: "Choose", exact: true }).click();
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await viewer.getByRole("button", { name: "All photos" }).click();
  await expect(viewer).toHaveCount(0);
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("2 / 6")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("2 / 6")).toHaveCount(0);

  // no review ask while they're still choosing
  await expect(page.getByRole("heading", { name: "While you wait…" })).toHaveCount(0);
  await page.getByRole("button", { name: "Send my picks" }).click();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toContainText("You chose 2 photos. Once you send them we start editing, and you can't change them after that.");
  await page.getByRole("button", { name: "Yes, send them" }).click();
  await expect(page.getByRole("heading", { name: "We're editing your photos" })).toBeVisible();
  // "While you wait…" (owner, Dec 17): five stars, each opening the review form with that star picked
  await expect(page.getByRole("heading", { name: "While you wait…" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Rate your session" }).getByRole("link")).toHaveCount(5);
  await expect(page.getByRole("link", { name: "5 out of 5 stars" })).toHaveAttribute("href", "/review?b=TH-20261203-5925&s=signature&r=5");
  await expect(page.getByText("Picks sent. Adrian gets an email with your list.")).toBeVisible();
  await expect(wall.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Send my picks" })).toHaveCount(0);
  expect(server.sent).toBe(true);
  expect([...server.picks].sort()).toEqual(["P1", "P2"]);
});

test("the owner changes how many they can choose while the page is open: raised, they choose more; lowered, it says how many to unpick (owner, Dec 13)", async ({ page }) => {
  const server = await fakeServer(page);
  server.signedIn = true;
  await page.goto("/gallery");
  const choose = (n: number) => page.getByRole("button", { name: `Choose ${n}`, exact: true });
  await choose(1).click();
  await choose(2).click();
  await choose(3).click();
  await expect(page.getByText("You've chosen all 2. Unpick one to swap it.")).toBeVisible();
  await expect(choose(3)).toHaveAttribute("aria-pressed", "false");
  server.limit = 3;
  await choose(3).click();
  await expect(page.getByText("3 of 3 chosen")).toBeVisible();
  await choose(4).click();
  await expect(page.getByText("You've chosen all 3. Unpick one to swap it.")).toBeVisible();
  server.limit = 1;
  await page.getByRole("button", { name: "Send my picks" }).click();
  await page.getByRole("button", { name: "Yes, send them" }).click();
  await expect(page.getByText("You can choose up to 1. Unpick 2 before you send.")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toHaveCount(0);
  expect(server.sent).toBe(false);
  await choose(1).click();
  await choose(2).click();
  await expect(page.getByText("1 of 1 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Send my picks" }).click();
  await page.getByRole("button", { name: "Yes, send them" }).click();
  await expect(page.getByText("Picks sent. Adrian gets an email with your list.")).toBeVisible();
  expect(server.picks).toEqual(["P3"]);
});

test("the second ask: after they send their picks, the form to sign or “No, thanks”, which doesn't ask again (owner, Dec 13)", async ({ page }) => {
  const server = await fakeServer(page);
  server.signedIn = true;
  server.portfolioUrl = "/waiver/sign?b=TH-1&s=abc&gallery=en";
  await page.goto("/gallery");
  const card = page.getByRole("heading", { name: "One more thing, now that you've seen your photos" });
  await page.getByRole("button", { name: "Choose 1", exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: "Send my picks" }).click();
  await page.getByRole("button", { name: "Yes, send them" }).click();
  await expect(card).toBeVisible();
  await expect(page.getByText("You can also say yes without showing any faces.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Yes, open the form" })).toHaveAttribute("href", "/waiver/sign?b=TH-1&s=abc&gallery=en");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByRole("button", { name: "No, thanks" }).click();
  await expect(page.getByText("No problem! Your photos stay private.")).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "We're editing your photos" })).toBeVisible();
  expect(server.portfolioUrl).toBeNull();
});

test("at the limit: they can't choose more, with a button to buy extra photos while there are some to buy (owner, Dec 13)", async ({ page }) => {
  const server = await fakeServer(page);
  server.signedIn = true;
  server.extras = { url: "/extras?b=TH-1&s=abc", photoCents: 1300, photosLeft: 6, fullCents: 25000, rawCents: 11500 };
  await page.goto("/gallery");
  const choose = (n: number) => page.getByRole("button", { name: `Choose ${n}`, exact: true });
  await choose(1).click();
  await choose(2).click();
  await choose(3).click();
  const ask = page.getByRole("dialog", { name: "You've chosen all 2" });
  await expect(ask).toContainText("You can't choose more than 2. To swap one, unpick it first. Want more? Buy extra photos, then come back and choose them.");
  await expect(ask.getByRole("link", { name: "Buy extra photos" })).toHaveAttribute("href", "/extras?b=TH-1&s=abc&pick=photos");
  await ask.getByRole("button", { name: "Not now" }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByText("2 of 2 chosen")).toBeVisible();
  await expect(choose(3)).toHaveAttribute("aria-pressed", "false");
  expect(server.picks).toEqual(["P1", "P2"]);
  // "Want more?" (owner, Dec 20): each option with its price, opening the extras page with it picked
  await expect(page.getByRole("heading", { name: "Want more?" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Extra edited photos\s*\$13 each, up to 6 more/ })).toHaveAttribute("href", "/extras?b=TH-1&s=abc&pick=photos");
  await expect(page.getByRole("link", { name: /Full edited gallery\s*Every usable photo from your session, edited: \$250/ })).toHaveAttribute("href", "/extras?b=TH-1&s=abc&pick=full");
  await expect(page.getByRole("link", { name: /RAW files\s*Every photo as taken, unedited: \$115/ })).toHaveAttribute("href", "/extras?b=TH-1&s=abc&pick=raw");
  // the same on a full-screen photo, on top of it
  await page.getByRole("button", { name: "Open photo 3", exact: true }).click();
  await page.getByRole("dialog", { name: "Open photo 3" }).getByRole("button", { name: "Choose", exact: true }).click();
  await ask.getByRole("button", { name: "Not now" }).click();
  await expect(ask).toHaveCount(0);
});

test("one email with two galleries picks one; Sign out goes back to the email box", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the list");
  const second: FamilyGalleryItem = { id: "22222222-2222-4222-8222-222222222222", babyName: "Lucia", sessionDate: "2025-04-02", stage: "editing" };
  const server = await fakeServer(page, [item, second]);
  server.signedIn = true;
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Your galleries" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Baby Lucia · Apr 2, 2025" })).toBeVisible();
  await page.getByRole("button", { name: "Baby Mateo · Nov 29, 2026" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Send my code" })).toBeVisible();
});

// Session 3: the delivered gallery. The cover and note, open until, the promise; while unpaid "Pay my balance" and
// downloads say they unlock; hearts (Favorites); Share with family; paid: download (computers) or the save sheet (phones).
const final: NonNullable<FamilyGallery["final"]> = {
  photos: [{ id: "E1", section: null, name: "DSC02001" }, { id: "E2", section: null, name: "DSC02002" }, { id: "E3", section: "Family", name: "DSC02003" }],
  sections: ["Family"],
  videos: [],
  coverId: "E2",
  note: "Mateo slept through the whole session. Enjoy!",
  closesAt: "2027-03-04T17:00:00.000Z",
  paid: false,
  downloads: true,
  payUrl: "/pay?b=TH-20261203-5925&s=secret",
  favorites: [],
  pending: 0,
  pendingHours: 72,
  link: null,
  marked: true,
};

async function deliveredServer(page: Page, paid: boolean, videos: typeof final.videos = [], over: Partial<typeof final> = {}) {
  const state = { favorites: [] as string[], link: null as string | null, downloads: [] as string[][] };
  // a family with a video booked Tiny Life at Home: the page welcomes the family, not the baby
  const welcome = videos.length ? { name: "Ana", family: true } : peek.welcome;
  const delivered = () => ({ ...peek, welcome, stage: "final", choosing: false, picks: ["P1", "P2"], sent: ["P1", "P2"], final: { ...final, videos, paid, marked: !paid, payUrl: paid ? null : final.payUrl, favorites: state.favorites, link: state.link, ...over } });
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [{ ...item, stage: "final" }] } }));
  await page.route(`**/api/gallery/${item.id}?*`, (route) => route.fulfill({ json: { gallery: delivered() } }));
  await page.route(`**/api/gallery/${item.id}/favorites`, (route) => {
    const { itemId, on } = route.request().postDataJSON() as { itemId: string; on: boolean };
    state.favorites = on ? [...state.favorites, itemId] : state.favorites.filter((x) => x !== itemId);
    return route.fulfill({ json: { favorites: state.favorites } });
  });
  await page.route(`**/api/gallery/${item.id}/link`, (route) => {
    const { on } = route.request().postDataJSON() as { on: boolean };
    state.link = on ? `http://localhost:3100/g/${state.link ? "B" : "A"}${"x".repeat(31)}` : null;
    return route.fulfill({ json: { link: state.link } });
  });
  await page.route(`**/api/gallery/${item.id}/downloads`, (route) => {
    const { itemIds } = route.request().postDataJSON() as { itemIds: string[] };
    state.downloads.push(itemIds);
    if (!paid) return route.fulfill({ status: 402, json: { error: "unpaid" } });
    return route.fulfill({ json: { files: itemIds.map((id) => (id.startsWith("V") ? { id, name: "Mateo.mp4", url: "/__video/Mateo.mp4" } : { id, name: `Mateo-${id}.jpg`, url: `/__file/${id}.jpg` })) } });
  });
  await page.route("**/__file/*", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/__video/*", (route) => route.fulfill({ body: "video", contentType: "video/mp4", headers: { "content-disposition": 'attachment; filename="Mateo.mp4"' } }));
  return state;
}

test("delivered, not paid yet: the cover and note, Pay my balance, downloads wait; hearts and Share with family work", async ({ page }, testInfo) => {
  const phone = testInfo.project.name !== "desktop-chrome";
  const server = await deliveredServer(page, false);
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await expect(page.getByText("Your edited photos are ready. Download them and share with family.")).toBeVisible();
  await expect(page.getByText("3 edited photos")).toBeVisible();
  await expect(page.getByText("Mateo slept through the whole session. Enjoy!")).toBeVisible();
  await expect(page.getByText("Your gallery is open until March 4, 2027. Download your copies before then.")).toBeVisible();
  await expect(page.getByText("Not in love with an edit?", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay my balance" })).toHaveAttribute("href", "/pay?b=TH-20261203-5925&s=secret");
  await expect(page.locator("#meta-pixel")).toHaveCount(0);

  await page.getByRole("button", { name: phone ? "Save all to my phone" : "Download all" }).click();
  await expect(page.getByText("Downloads unlock once your balance is paid.")).toBeVisible();
  expect(server.downloads).toEqual([]);

  const wall = page.getByRole("list", { name: "Your photos" });
  await expect(wall.getByRole("listitem")).toHaveCount(3);
  // each finished photo's number under it, like the sneak peek (owner, Dec 19)
  await expect(wall.getByRole("listitem").first()).toContainText("DSC02001");
  await expect(wall.getByRole("listitem").last()).toContainText("DSC02003");
  // not paid yet: every photo asks for the copy with the logo (owner, Dec 4)
  await expect(wall.locator("img").first()).toHaveAttribute("src", /&w=1$/);
  // "Loved your session?" above the photos (the review form, signed link; a tapped star comes picked)
  await expect(page.getByRole("heading", { name: "Loved your session?" })).toBeVisible();
  await expect(page.getByRole("link", { name: "4 out of 5 stars" })).toHaveAttribute("href", "/review?b=TH-20261203-5925&s=signature&r=4");
  await page.getByRole("button", { name: "Favorite 1", exact: true }).click();
  await expect(page.getByRole("button", { name: "Favorite 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Favorites (1)" }).click();
  await expect(wall.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("tab", { name: "Family" }).click();
  await expect(wall.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("tab", { name: "All" }).click();

  // full screen: back to all photos, the heart and Download under the photo
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "Open photo 2" });
  // its number right under the photo (owner, Dec 19)
  await expect(viewer.getByText("DSC02002", { exact: true })).toBeVisible();
  await viewer.getByRole("button", { name: "Favorite" }).click();
  await expect(viewer.getByRole("button", { name: "Favorite" })).toHaveAttribute("aria-pressed", "true");
  await viewer.getByRole("button", { name: phone ? "Save to my phone" : "Download" }).click();
  await expect(page.getByText("Downloads unlock once your balance is paid.")).toBeVisible();
  await viewer.getByRole("button", { name: "All photos" }).click();
  await expect(page.getByRole("tab", { name: "Favorites (2)" })).toBeVisible();
  expect(server.favorites).toEqual(["E1", "E2"]);

  // Share with family: make a link, then a new one, then off
  await page.getByRole("button", { name: "Share with family" }).click();
  const share = page.getByRole("dialog", { name: "Share with family" });
  await expect(share.getByText("The link is off.")).toBeVisible();
  await share.getByRole("button", { name: "Make a link" }).click();
  await expect(share.getByRole("textbox")).toHaveValue(/\/g\/Ax{31}$/);
  await expect(page.getByText("Link made. Copy it and send it to your family.")).toBeVisible();
  await share.getByRole("button", { name: "Make a new link" }).click();
  await expect(share.getByRole("textbox")).toHaveValue(/\/g\/Bx{31}$/);
  await share.getByRole("button", { name: "Turn the link off" }).click();
  await expect(share.getByText("The link is off.")).toBeVisible();
  await share.getByRole("button", { name: "Close" }).click();
  await expect(share).toHaveCount(0);
});

test("delivered and paid: computers download one photo or a zip of the selected; phones get the save sheet", async ({ page }, testInfo) => {
  const phone = testInfo.project.name !== "desktop-chrome";
  const server = await deliveredServer(page, true);
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay my balance" })).toHaveCount(0);
  // paid: clean photos (new URLs, so no marked copy comes from the browser's cache)
  await expect(page.getByRole("list", { name: "Your photos" }).locator("img")).toHaveCount(3);
  await expect(page.locator('img[src*="w=1"]')).toHaveCount(0);
  if (phone) {
    await page.getByRole("button", { name: "Save all to my phone" }).click();
    const sheet = page.getByRole("dialog", { name: "Save to your phone" });
    await expect(sheet.getByRole("button", { name: "Save photos 1–3" })).toBeEnabled();
    expect(server.downloads).toEqual([["E1", "E2", "E3"]]);
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toHaveCount(0);
    return;
  }
  const one = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download 1", exact: true }).click();
  expect((await one).suggestedFilename()).toBe("Mateo-E1.jpg");
  await expect(page.getByText("Your download started.")).toBeVisible();

  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  await page.getByRole("button", { name: "Open photo 3", exact: true }).click();
  await expect(page.getByText("2 selected")).toBeVisible();
  const zip = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download selected" }).click();
  expect((await zip).suggestedFilename()).toBe("Tiny Humans photos - Baby Mateo.zip");
  expect(server.downloads).toEqual([["E1"], ["E2", "E3"]]);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("2 selected")).toHaveCount(0);
});

// Tiny Life at Home (owner, Dec 12): the finished gallery has Photos, then a Video section.
test("delivered and paid: black and white still owed asks to pay, and Want more? offers what's left (owner, Dec 20)", async ({ page }) => {
  await deliveredServer(page, true);
  const extras = { url: "/extras?b=TH-1&s=abc", photoCents: 1300, photosLeft: 0, fullCents: 25000, rawCents: 11500 };
  const due = { cents: 1000, url: "/pay?b=TH-1&s=xyz", bw: true };
  await page.route(`**/api/gallery/${item.id}?*`, (route) =>
    route.fulfill({ json: { gallery: { ...peek, stage: "final", choosing: false, picks: ["P1", "P2"], sent: ["P1", "P2"], extras, due, final: { ...final, paid: true, marked: false, payUrl: null } } } }),
  );
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Your black and white photos" })).toBeVisible();
  await expect(page.getByText("$10 for the black and white photos past your free ones.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pay $10" })).toHaveAttribute("href", due.url);
  await expect(page.getByRole("link", { name: "Pay my balance" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Want more?" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Extra edited photos/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Full edited gallery/ })).toHaveAttribute("href", "/extras?b=TH-1&s=abc&pick=full");
  await expect(page.getByRole("link", { name: /RAW files/ })).toHaveAttribute("href", "/extras?b=TH-1&s=abc&pick=raw");
});

test("a family with a video: Photos and Video; the tap plays it from its own address, and it can be saved", async ({ page }, testInfo) => {
  const phone = testInfo.project.name !== "desktop-chrome";
  const server = await deliveredServer(page, true, [{ id: "V1", size: 40_000_000 }]);
  const asked: string[] = [];
  await page.route("**/api/gallery/video/**", (route) => (asked.push(new URL(route.request().url()).pathname), route.fulfill({ status: 500, json: { error: "generic" } })));
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Ana family" })).toBeVisible();
  await expect(page.getByText("Your edited photos and your video are ready. Download them and share with family.")).toBeVisible();
  await expect(page.getByRole("button", { name: phone ? "Save all photos to my phone" : "Download all photos" })).toBeVisible();
  // photos first
  await expect(page.getByRole("tab", { name: "Photos", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("list", { name: "Your photos" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("tab", { name: "Video", exact: true }).click();
  await expect(page.getByRole("list", { name: "Your photos" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Favorites" })).toHaveCount(0);
  await expect(page.locator("video")).toHaveAttribute("poster", `/api/gallery/photo/V1?g=${item.id}&size=web&l=en`);
  // nothing of the video is asked for until the tap; one that can't load says so, and the button is back to try again
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Play the video" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The video didn't load. Please try again." })).toBeVisible();
  expect(new Set(asked)).toEqual(new Set(["/api/gallery/video/V1"]));
  await expect(page.getByRole("button", { name: "Play the video" })).toBeVisible();

  if (phone) {
    await page.getByRole("button", { name: "Save the video to my phone" }).click();
    const sheet = page.getByRole("dialog", { name: "Save to your phone" });
    await expect(sheet.getByText("tap Save Video", { exact: false })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Save the video" })).toBeEnabled();
    await sheet.getByRole("button", { name: "Close" }).click();
  } else {
    const file = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download the video" }).click();
    expect((await file).suggestedFilename()).toBe("Mateo.mp4");
  }
  expect(server.downloads).toEqual([["V1"]]);
  await page.getByRole("tab", { name: "Photos", exact: true }).click();
  await expect(page.getByRole("list", { name: "Your photos" }).getByRole("listitem")).toHaveCount(3);
});

test("not paid yet: the video shows its still with the logo and opens once they pay; no video, no switch", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "android-chrome", "Two browsers cover it");
  const server = await deliveredServer(page, false, [{ id: "V1", size: 40_000_000 }]);
  await page.goto("/gallery");
  await page.getByRole("tab", { name: "Video", exact: true }).click();
  await expect(page.getByText("Your video opens as soon as your balance is paid.")).toBeVisible();
  await expect(page.locator('img[src*="/api/gallery/photo/V1"]')).toHaveAttribute("src", /&w=1$/);
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Play the video" })).toHaveCount(0);
  await page.getByRole("button", { name: /(Save|Download) the video/ }).click();
  await expect(page.getByText("Downloads unlock once your balance is paid.")).toBeVisible();
  expect(server.downloads).toEqual([]);

  // every other bundle: the page as it was
  await page.unrouteAll();
  await deliveredServer(page, true);
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Video", exact: true })).toHaveCount(0);
});

test("phones: Save to my phone on a full-screen photo opens Save this photo on top of it (owner, Dec 4)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chrome", "Phones save through the share menu; computers download straight away");
  const server = await deliveredServer(page, true);
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await page.getByRole("button", { name: "Open photo 2", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "Open photo 2" });
  await viewer.getByRole("button", { name: "Save to my phone" }).click();
  const sheet = page.getByRole("dialog", { name: "Save to your phone" });
  const button = sheet.getByRole("button", { name: "Save this photo" });
  await expect(button).toBeEnabled();
  expect(server.downloads).toEqual([["E2"]]);
  // on top of the photo: the button can be tapped where it is (nothing covers it)
  const box = (await button.boundingBox())!;
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="dialog"]')?.getAttribute("aria-labelledby"), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(hit).toBe("save-title");
  // Close goes back to the same photo, still full screen
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(viewer).toBeVisible();
});

test("a family link that was turned off (or never made) says so, and isn't indexed or measured", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "android-chrome", "Two browsers cover a static page");
  await page.goto(`/g/${"Z".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "Family photos" })).toBeVisible();
  await expect(page.getByText("This link was turned off by the family.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator("#meta-pixel")).toHaveCount(0);
});

test("after day 30 the gallery is closed: no photos, the date and how to reach us", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "android-chrome", "Two browsers cover a message page");
  const photoRequests: string[] = [];
  await page.route("**/api/gallery/photo/**", (route) => (photoRequests.push(route.request().url()), route.fulfill({ status: 409, json: { error: "closed" } })));
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [{ ...item, stage: "closed" }] } }));
  await page.route(`**/api/gallery/${item.id}?*`, (route) =>
    route.fulfill({ json: { gallery: { ...peek, stage: "closed", closedOn: "2027-03-04T18:00:00.000Z", limit: 0, choosing: false, photos: [], sections: [], final: null } } }),
  );
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This gallery is closed" })).toBeVisible();
  await expect(page.getByText("It closed on March 4, 2027. Need a photo? Write to us at hello@tinyhumans.photography.")).toBeVisible();
  await expect(page.locator('img[src*="/api/gallery/photo/"]')).toHaveCount(0);
  expect(photoRequests).toEqual([]);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Send my code" })).toBeVisible();
});

test("the gallery's review card opens the review form with its signed link (b + s), not the email's token", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "android-chrome", "Two browsers cover the form");
  const asked: string[] = [];
  const posted: unknown[] = [];
  await page.route("**/api/review*", (route) => {
    if (route.request().method() === "POST") return (posted.push(route.request().postDataJSON()), route.fulfill({ json: { ok: true } }));
    asked.push(new URL(route.request().url()).search);
    return route.fulfill({ json: { firstName: "Maria", suggestedName: "Maria L.", review: null } });
  });
  await page.goto("/review?b=TH-20261203-5925&s=signature");
  await expect(page.getByRole("heading", { name: "Maria, how was your session?" })).toBeVisible();
  expect(asked).toEqual(["?b=TH-20261203-5925&s=signature"]);
  await page.getByRole("radio", { name: "5 stars" }).check({ force: true });
  await page.getByLabel("Tell us about your session").fill("Adrian and Alondra were wonderful.");
  await page.getByRole("button", { name: "Send my review" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ b: "TH-20261203-5925", s: "signature", rating: 5, body: "Adrian and Alondra were wonderful.", displayName: "Maria L.", consentPublic: false });
});

// Owner, Dec 17: a star tapped in an email or page opens the review form with that star already picked.
test("a tapped star comes already picked in the review form", async ({ page }) => {
  const posted: unknown[] = [];
  await page.route("**/api/review*", (route) => {
    if (route.request().method() === "POST") return (posted.push(route.request().postDataJSON()), route.fulfill({ json: { ok: true } }));
    return route.fulfill({ json: { firstName: "Maria", suggestedName: "Maria L.", review: null } });
  });
  await page.goto("/review?b=TH-20261203-5925&s=signature&r=4");
  await expect(page.getByRole("heading", { name: "Maria, how was your session?" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "4 stars" })).toBeChecked();
  await page.getByLabel("Tell us about your session").fill("So calm and patient with Mateo.");
  await page.getByRole("button", { name: "Send my review" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toMatchObject({ b: "TH-20261203-5925", s: "signature", rating: 4 });
});

// After delivery, "Reopen sneak peek" with a number (owner, Dec 18): their finished photos stay, the box says how many
// more they can choose, and they can send fewer after a question that says how many are left.
test("after delivery: N more to choose from the sneak peek, and fewer can still be sent after a question (owner, Dec 18)", async ({ page }) => {
  let picks = ["P1", "P2"];
  let sent = ["P1", "P2"];
  const view = () => ({ ...peek, stage: "final", limit: 4, choosing: sent.length < 4, picks, sent, final: { ...final, pending: sent.length - 2 } });
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [{ ...item, stage: "final" }] } }));
  await page.route(`**/api/gallery/${item.id}?*`, (route) => route.fulfill({ json: { gallery: view() } }));
  await page.route(`**/api/gallery/${item.id}/picks`, (route) => {
    const { itemId, chosen } = route.request().postDataJSON() as { itemId: string; chosen: boolean };
    picks = chosen ? [...picks, itemId] : picks.filter((x) => x !== itemId);
    return route.fulfill({ json: { picks, limit: 4 } });
  });
  await page.route(`**/api/gallery/${item.id}/send?*`, (route) => ((sent = [...picks]), route.fulfill({ json: { gallery: view() } })));
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "You can choose 2 more photos" })).toBeVisible();
  await expect(page.getByText("Choose your new photos from your sneak peek. The ones you already sent stay as they are.")).toBeVisible();
  await page.getByRole("button", { name: "Choose my extra photos" }).click();
  // nothing new chosen yet: one pick, not "1 extra picks"
  await expect(page.getByRole("button", { name: "Send my extra pick" })).toBeVisible();
  await page.getByRole("button", { name: "Choose 3", exact: true }).click();
  await expect(page.getByText("3 of 4 chosen")).toBeVisible();
  await page.getByRole("button", { name: "Send my extra pick" }).click();
  await expect(page.getByRole("dialog", { name: "Send your picks?" })).toContainText("You chose 1 of 2. You can still choose 1 more. Send anyway?");
  await page.getByRole("button", { name: "Keep choosing" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(sent).toEqual(["P1", "P2"]);
  await page.getByRole("button", { name: "Send my extra pick" }).click();
  await page.getByRole("button", { name: "Yes, send them" }).click();
  // back on their finished gallery
  await expect(page.getByText("Your extra photo is being edited. It shows up here within 72 hours.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "You can choose 1 more photo" })).toBeVisible();
  expect(sent).toEqual(["P1", "P2", "P3"]);
});

// Owner, Dec 15: the owner lets a family download their sneak peek (they bought the RAW files). Big files never wait in
// the page's memory: on a computer (Chrome) one zip is written to the disk as the files arrive; on a phone each file
// downloads by itself. Each photo also gets its own download button.
test("the RAW files: Download all, and a download button on each sneak peek photo", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const phone = testInfo.project.name !== "desktop-chrome";
  const two = photos.slice(0, 2);
  const asked: string[][] = [];
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/gallery", (route) => route.fulfill({ json: { galleries: [item] } }));
  await page.route(`**/api/gallery/${item.id}?*`, (route) => route.fulfill({ json: { gallery: { ...peek, photos: two, sections: [], originals: { count: 2, raw: true } } } }));
  await page.route(`**/api/gallery/${item.id}/downloads`, (route) => {
    const { itemIds } = route.request().postDataJSON() as { itemIds: string[] };
    asked.push(itemIds);
    return route.fulfill({ json: { files: itemIds.map((id) => ({ id, name: `DSC0${id}.ARW`, url: `/__raw/${id}.ARW` })) } });
  });
  await page.route("**/__raw/*", (route) => route.fulfill({ body: "raw bytes", contentType: "image/x-sony-arw", headers: { "content-disposition": "attachment" } }));
  // a computer's "Save as" box, faked: it keeps the zip's name and size
  await page.addInitScript(() => {
    const w = window as unknown as { showSaveFilePicker: unknown; savedZip: { name: string; bytes: number } };
    w.showSaveFilePicker = async (o: { suggestedName: string }) => {
      let bytes = 0;
      return { createWritable: async () => new WritableStream<Uint8Array>({ write: (c) => void (bytes += c.length), close: () => void (w.savedZip = { name: o.suggestedName, bytes }) }) };
    };
  });
  await page.goto("/gallery");
  const box = page.getByRole("heading", { name: "Your original files" });
  await expect(box).toBeVisible();
  await expect(page.getByText("Download all 2 photos from your session, just as the camera took them.")).toBeVisible();
  await expect(page.getByText("They're RAW files: they open in editing apps like Lightroom or Photoshop", { exact: false })).toBeVisible();
  await expect(page.getByText("They're big files, so it's easiest on a computer.")).toHaveCount(phone ? 1 : 0);
  // choosing still works next to it
  await expect(page.getByRole("button", { name: "Choose 1" })).toBeVisible();

  const downloads: string[] = [];
  page.on("download", (d) => downloads.push(d.suggestedFilename()));
  await page.getByRole("button", { name: "Download all 2" }).click();
  await expect(page.getByText("Done: 2 files downloaded.")).toBeVisible({ timeout: 15_000 });
  expect(asked).toEqual([["P1", "P2"]]);
  if (phone) await expect.poll(() => downloads.length).toBe(2);
  else {
    const zip = await page.evaluate(() => (window as unknown as { savedZip: { name: string; bytes: number } }).savedZip);
    expect(zip.name).toBe("Tiny Humans photos - Baby Mateo - RAW.zip");
    expect(zip.bytes).toBeGreaterThan(2 * "raw bytes".length);
  }

  await page.getByRole("button", { name: "Download the original 2" }).click();
  await expect(page.getByText("Your download started.")).toBeVisible();
  expect(asked.at(-1)).toEqual(["P2"]);
});

test("delivered, view only (the owner turned downloads off): no download buttons, even paid", async ({ page }) => {
  await deliveredServer(page, true, [], { downloads: false });
  await page.goto("/gallery");
  await expect(page.getByText("Your edited photos are ready. Take a look and share them with family.")).toBeVisible();
  await expect(page.getByText("Your gallery is open until March 4, 2027.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share with family" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Download all|Save all to my phone|Select)$/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Download|Save to my phone) 1$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Open photo 1", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Open photo 1" }).getByRole("button", { name: /^(Download|Save to my phone)$/ })).toHaveCount(0);
});

// "See what they see" (owner, Dec 17): the owner opens a family's gallery from their card. Nothing is saved or sent.
test("See what they see: the family's gallery for the owner, with the card's cover and note, saving nothing", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (r) => r.method() === "POST" && r.url().includes("/api/gallery") && posts.push(r.url()));
  await page.route("**/api/gallery/photo/**", (route) => route.fulfill({ path: "public/portfolio/basket-nap.jpg", contentType: "image/jpeg" }));
  await page.route("**/api/admin/client-gallery/preview?*", (route) =>
    route.fulfill({ json: { gallery: { ...peek, stage: "final", choosing: false, final: { ...final, note: "Saved note" } }, delivered: false, parentName: "Maria" } }),
  );
  // the card left its cover and note (not saved yet)
  await page.addInitScript(() => localStorage.setItem("th-gallery-preview", JSON.stringify({ reference: "TH-20261203-5925", cover: "E3", note: "Enjoy, Maria!", at: Date.now() })));
  await page.goto("/gallery/preview?b=TH-20261203-5925");
  await expect(page.getByText("Preview: Maria's gallery the way they see it once you deliver. Nothing you tap here is saved or sent.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Welcome, Mateo" })).toBeVisible();
  await expect(page.getByText("Enjoy, Maria!")).toBeVisible();
  await expect(page.getByText("Saved note")).toHaveCount(0);
  // the photos load for the owner (o=1), with the watermark while unpaid, like the family's
  await expect.poll(() => page.locator("img[src*='/api/gallery/photo/']").first().getAttribute("src")).toMatch(/&w=1&o=1$/);
  await page.getByRole("button", { name: "Favorite 1", exact: true }).click();
  await expect(page.getByRole("button", { name: "Favorite 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Preview:" })).toHaveText("Preview: on their gallery this button works. Nothing is saved or sent from here.");
  expect(posts).toEqual([]);
});

test("See what they see, signed out of the owner area: says to sign in first", async ({ page }) => {
  await page.route("**/api/admin/client-gallery/preview?*", (route) => route.fulfill({ status: 401, json: { error: "signed_out" } }));
  await page.goto("/gallery/preview?b=TH-20261203-5925");
  await expect(page.getByText("Sign in to the owner area on this phone or computer first, then tap See what they see again.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Leads" })).toHaveAttribute("href", "/admin/leads");
});
