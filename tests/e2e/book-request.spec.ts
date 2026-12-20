import { expect, test, type Page } from "@playwright/test";
import { BUILT_IN } from "@/config/media";
import { hydrated } from "./fixtures/hydration";

/**
 * /book (brief 02): 1) When 2) Your details (4 boxes, "Request this time" / "Request my spot")
 * 3) Request sent. Nothing is paid. Mock provider: requests live in the test server's memory; a requested time is
 * held from other visitors for 12 hours.
 */

const INSTAGRAM_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 389.0.0.29.87 (iPhone15,2; iOS 18_5; en_US; en; scale=3.00; 1179x2556; 739461213)";

const openDays = (page: Page) => page.locator('button[aria-label*="time available"], button[aria-label*="times available"]');

test.beforeEach(async ({ page }) => {
  // never count steps from a test; a payment or the old booking API must never be reached
  await page.route("**/api/booking/funnel", (r) => r.fulfill({ status: 204 }));
  await page.route(/\/api\/booking\/(create|deposit)|stripe\.com/, (r) => r.abort());
});

/**
 * Each test and browser takes its own day next month: the three browsers run at once against one test server, and a
 * time one of them requests is held from the others (that's the feature).
 */
const PROJECT_SLOT: Record<string, number> = { "iphone-safari": 0, "android-chrome": 1, "desktop-chrome": 2 };
const dayFor = (k: number) => (PROJECT_SLOT[test.info().project.name] ?? 0) * 6 + k;

/** Screen 1: next month, its open day number `k` (per test and browser), and that day's first time. */
/** The calendar has loaded (one calendar: a CI Android run once caught two for a moment while the page settled). */
async function calendarReady(page: Page) {
  await expect(page.locator('[role="grid"]')).toHaveCount(1);
  await expect(page.locator('[role="grid"]')).toHaveAttribute("aria-busy", "false");
}

async function pickTime(page: Page, k: number) {
  await expect(page.getByRole("heading", { name: "When should we come?" })).toBeVisible();
  await calendarReady(page);
  await page.getByRole("button", { name: "Next month" }).click();
  await calendarReady(page);
  const open = await openDays(page).count();
  await openDays(page).nth(dayFor(k) % open).click();
  const time = page.locator('label[for^="time-"]').first();
  await expect(time).toBeVisible();
  const label = (await time.innerText()).split("\n")[0].trim();
  await time.click();
  // the time is picked before the test moves on, so a missed tap fails here, not at "Next"
  await expect(page.locator('input[id^="time-"]:checked')).toHaveCount(1);
  return label;
}

/** Screen 2: the four boxes (after React has hydrated them). */
async function details(page: Page, who = { firstName: "Dana", mobile: "305-555-0122", email: "dana.request@example.com", zip: "33139" }) {
  await page.getByRole("button", { name: "Next: your details" }).click();
  await expect(page.getByRole("heading", { name: "Where should we text you?" })).toBeFocused();
  await hydrated(page, "#request-firstName");
  for (const [k, v] of Object.entries(who)) await page.fill(`#request-${k}`, v);
}

async function send(page: Page) {
  // the server refuses requests sent faster than a person (3 s)
  await page.waitForTimeout(3200);
  await page.getByRole("button", { name: /^(Request this time|Request my spot)$/ }).click();
}

test("a family sends a request in 3 screens and 4 boxes, with nothing to pay", async ({ page }) => {
  const posted: Record<string, unknown>[] = [];
  page.on("request", (r) => r.url().includes("/api/booking/request") && posted.push(r.postDataJSON()));
  await page.goto("/book?bundle=our-little-story&utm_source=facebook");
  await expect(page.getByText("Our Little Story", { exact: false }).first()).toBeVisible();
  const time = await pickTime(page, 0);
  await details(page);
  // exactly four typed boxes on this screen, and the text box isn't ticked for them
  await expect(page.locator('input[id^="request-"]:not(#request-hp):not([type="checkbox"])')).toHaveCount(4);
  await expect(page.getByRole("checkbox", { name: /Text me about this request/ })).not.toBeChecked();
  await expect(page.getByText(new RegExp(`${time.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} · Our Little Story · \\$`))).toBeVisible();
  await send(page);
  await expect(page.getByRole("heading", { name: "Request sent, Dana." })).toBeFocused();
  await expect(page.getByText("Adrian or Alondra will text you at (305) 555-0122 to confirm", { exact: false })).toBeVisible();
  await expect(page.getByText("We're holding this time for you for 12 hours.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "(786) 222-7194" })).toHaveAttribute("href", "sms:+17862227194");
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ type: "date", bundleId: "our-little-story", babyCount: 1, firstName: "Dana", mobile: "305-555-0122", zip: "33139", textConsent: false });
});

test("the calendar can't load: it says so with Try again and our number, never a month of crossed-out days (Dec 12)", async ({ page }) => {
  let down = true;
  await page.route("**/api/booking/availability?*", (r) => (down ? r.fulfill({ status: 502, json: { error: "We couldn't reach our calendar just now.", code: "calendar_unavailable" } }) : r.fallback()));
  await page.goto("/book?bundle=our-little-story");
  const box = page.locator("main").getByRole("alert");
  await expect(box).toContainText("We couldn't load our open days just now. Please try again, or text us at (786) 222-7194.");
  await expect(box.getByRole("link", { name: "(786) 222-7194" })).toHaveAttribute("href", "sms:+17862227194");
  await expect(page.locator('[role="grid"]')).toHaveCount(0);
  await expect(page.getByText("Faded days are booked or closed.")).toHaveCount(0);
  await expect(page.getByText("We couldn't send your request", { exact: false })).toHaveCount(0);
  // another month is still one tap away, and Try again brings the days back
  await expect(page.getByRole("button", { name: "Next month" })).toBeEnabled();
  down = false;
  await box.getByRole("button", { name: "Try again" }).click();
  await calendarReady(page);
  await expect(page.getByText("Faded days are booked or closed.")).toBeVisible();
  await pickTime(page, 4);
});

test("the connection drops for a moment: the calendar loads by itself, with no message (Dec 12)", async ({ page }) => {
  let asked = 0;
  await page.route("**/api/booking/availability?*", (r) => (++asked === 1 ? r.abort() : r.fallback()));
  await page.goto("/book?bundle=our-little-story");
  await calendarReady(page);
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  expect(asked).toBeGreaterThan(1);
  await pickTime(page, 4);
});

test("Tiny Life at Home: picked from its card link, our cameras instead of backdrops on Request sent (owner, Nov 28)", async ({ page }) => {
  await page.goto("/book?bundle=tiny-life-at-home");
  await hydrated(page, "#request-title");
  await expect(page.getByText(/Tiny Life at Home · \$/)).toBeVisible();
  await expect(page.getByText("Candid at home")).toBeVisible();
  // no backdrops: no prop-ideas box on the details screen; the first free time (another test may hold one that day)
  await pickTime(page, 3);
  await details(page, { firstName: "Lia", mobile: "305-555-0177", email: "lia.request@example.com", zip: "33139" });
  await expect(page.getByLabel(/Colors or ideas/)).toHaveCount(0);
  await send(page);
  await expect(page.getByText("We come to your home with our cameras: no backdrops, no posing.")).toBeVisible();
  await expect(page.getByText("We come to your home with lights, backdrops and wraps.")).toHaveCount(0);
});

test("Not born yet: a due date instead of a time; a day at 5–14 days old once baby arrives (owner, Nov 28; Dec 17)", async ({ page }) => {
  await page.goto("/book?bundle=little-moments");
  await expect(page.getByRole("heading", { name: "When should we come?" })).toBeVisible();
  await hydrated(page, "#request-title");
  await page.getByRole("button", { name: "Not born yet" }).click();
  await expect(page.getByText("Pick the date closest to your due date. When baby arrives, text us and we'll set a day when baby is 5–14 days old.")).toBeVisible();
  // a date too far ahead stops screen 1
  const max = await page.locator("#request-due").getAttribute("max");
  await page.getByRole("button", { name: "Next: your details" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Pick your due date.");
  const due = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  expect(due <= max!).toBe(true);
  await page.fill("#request-due", due);
  await details(page, { firstName: "Maya", mobile: "(786) 555-0199", email: "maya.due@example.com", zip: "33301" });
  await expect(page.getByText(/Due date: .* · Little Moments · \$/)).toBeVisible();
  await send(page);
  await expect(page.getByRole("heading", { name: "Request sent, Maya." })).toBeVisible();
  await expect(page.getByText("to save your spot near", { exact: false })).toBeVisible();
});

test("the menu's /book: the bundles side by side with the middle one checked and the calendar showing; twins add the extra-baby price", async ({ page }) => {
  await page.goto("/book");
  await expect(page.getByText("Choose your bundle")).toBeVisible();
  // like "Check dates": the middle bundle is checked, so the calendar is already there (owner, Nov 16)
  await expect(page.getByRole("radio", { name: /Our Little Story/ })).toBeChecked();
  await expect(page.locator('[role="grid"]')).toBeVisible();
  // every bundle with its details, cheapest first (owner, Nov 16), as a radio group (brief 05b)
  const cards = page.locator('main fieldset label:has(input[type="radio"])');
  await expect(cards).toHaveCount(4);
  await expect(cards.first()).toContainText("Little Moments");
  // Tiny Life at Home by its price, before Our Family Story, without its "New" label any more (owner, Dec 20)
  const life = cards.nth(2);
  await expect(life).toContainText("Tiny Life at Home");
  await expect(life).not.toContainText("New");
  await expect(cards.last()).toContainText("Our Family Story");
  // only the picked one is yellow, whatever its badge says; it moves with the tap (owner, Dec 12)
  const borders = () => cards.evaluateAll((all) => all.map((c) => getComputedStyle(c).borderTopStyle));
  expect(await borders()).toEqual(["dashed", "solid", "dashed", "dashed"]);
  await page.getByRole("radio", { name: /Tiny Life at Home/ }).check();
  await expect.poll(borders).toEqual(["dashed", "dashed", "solid", "dashed"]);
  // its row and box say its candid photos, on phones too (owner, Dec 17), and no tiny movie (owner, Dec 20)
  await expect(life).toContainText("25 candid photos");
  await expect(life).not.toContainText("movie");
  await expect(page.locator("main fieldset [aria-live]")).not.toContainText("movie");
  await expect(page.locator("main fieldset [aria-live]")).toContainText("No backdrops, no posing");
  await expect(cards.first()).toContainText("edited digital photos");
  await page.getByRole("radio", { name: /Little Moments/ }).check();
  // under the rows: the picked bundle's looks (owner, Nov 24); from 640 px every card also lists its features
  await expect(page.locator("main fieldset [aria-live]")).toContainText("Little Moments · 1 look");
  await expect(page.locator("main fieldset [aria-live]")).toContainText("Cozy Wrap: our signature pose, baby swaddled and sleeping on your choice of backdrop.");
  await page.getByText("Twins? +$125 per extra baby").click();
  await pickTime(page, 1);
  await details(page);
  await expect(page.getByText(/· Little Moments · \$/)).toBeVisible();
  // back on screen 1 the bundles are still there, the one picked still checked, and another is one tap away
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("radio", { name: /Little Moments/ })).toBeChecked();
  await page.getByRole("radio", { name: /Our Family Story/ }).check();
  await expect(page.getByRole("radio", { name: /Our Family Story/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Little Moments/ })).not.toBeChecked();
});

test("a requested time is held from other families; one taken meanwhile sends them back to the times, details kept", async ({ page, browser }) => {
  // family A picks a time and reaches their details
  await page.goto("/book?bundle=forever-little");
  const time = await pickTime(page, 2);
  const day = await page.locator('[role="grid"] button[aria-pressed="true"], [role="grid"] [aria-selected="true"]').first().getAttribute("aria-label");
  await details(page, { firstName: "Ana", mobile: "3055550101", email: "ana.first@example.com", zip: "33139" });

  // family B sends a request for the same time first
  const other = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.77" }, userAgent: INSTAGRAM_UA });
  const b = await other.newPage();
  await b.route("**/api/booking/funnel", (r) => r.fulfill({ status: 204 }));
  await b.goto("/book?bundle=forever-little");
  await calendarReady(b);
  await b.getByRole("button", { name: "Next month" }).click();
  await b.locator(`[role="grid"] button[aria-label="${day}"]`).click();
  await b.locator('label[for^="time-"]', { hasText: time }).first().click();
  await details(b, { firstName: "Bea", mobile: "3055550102", email: "bea.second@example.com", zip: "33139" });
  await send(b);
  await expect(b.getByRole("heading", { name: "Request sent, Bea." })).toBeVisible();

  // a third visitor no longer sees that time
  const third = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.78" } });
  const c = await third.newPage();
  await c.route("**/api/booking/funnel", (r) => r.fulfill({ status: 204 }));
  await c.goto("/book?bundle=forever-little");
  await calendarReady(c);
  await c.getByRole("button", { name: "Next month" }).click();
  await calendarReady(c);
  // the same day: one time fewer (or no times left), and never the requested one
  const cell = c.locator(`[role="grid"] button[aria-label^="${day!.split(",").slice(0, 3).join(",")},"]`);
  await expect(cell).not.toHaveAttribute("aria-label", day!);
  if (await cell.isEnabled()) {
    await cell.click();
    await expect(c.locator('label[for^="time-"]').first()).toBeVisible();
    await expect(c.locator('label[for^="time-"]', { hasText: new RegExp(`^${time.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) })).toHaveCount(0);
  }
  await other.close();
  await third.close();

  // family A sends: that time is gone, so back to screen 1 with the reason; their details are still there
  await send(page);
  await expect(page.getByRole("heading", { name: "When should we come?" })).toBeFocused();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Someone just booked that time. Pick another one. What you typed is saved.");
  await pickTime(page, 3);
  await page.getByRole("button", { name: "Next: your details" }).click();
  await expect(page.locator("#request-firstName")).toHaveValue("Ana");
  await expect(page.locator("#request-mobile")).toHaveValue("3055550101");
});

test("wrong boxes are explained in words; a ZIP outside Florida stops the request", async ({ page }) => {
  await page.goto("/book?bundle=little-moments");
  await pickTime(page, 4);
  await details(page, { firstName: " ", mobile: "12345", email: "not-an-email", zip: "331" });
  await send(page);
  await expect(page.getByText("Add your first name.")).toBeVisible();
  await expect(page.getByText("Enter a 10-digit US mobile number, like 305 555 0100.")).toBeVisible();
  await expect(page.getByText("Check your email. It needs an @ and a dot, like ana@gmail.com.")).toBeVisible();
  await expect(page.getByText("Enter a 5-digit ZIP code.")).toBeVisible();
  await expect(page.locator("#request-firstName")).toBeFocused();
  for (const [k, v] of Object.entries({ firstName: "Lee", mobile: "3055550111", email: "lee@example.com", zip: "10001" })) await page.fill(`#request-${k}`, v);
  await expect(page.getByText("We only come to homes in Florida.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Request this time" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("We only come to homes in Florida.");
  await expect(page.getByRole("heading", { name: "Where should we text you?" })).toBeVisible();
});

test("a gallery picture picked as inspiration shows on /book and goes with the request (owner, Nov 11)", async ({ page }) => {
  // the second picture of the one "Little moments" gallery
  const picture = BUILT_IN.sections.flatMap((x) => x.photos)[1];
  const posted: Record<string, unknown>[] = [];
  page.on("request", (r) => r.url().includes("/api/booking/request") && posted.push(r.postDataJSON()));
  await page.goto("/portfolio");
  await page.getByRole("button", { name: new RegExp(`^Open photo 2 of \\d+: `) }).click();
  const viewer = page.getByRole("dialog", { name: "Photo viewer" });
  await viewer.getByRole("link", { name: "Use this one as my inspiration" }).click();
  await expect(page).toHaveURL(new RegExp(`/bundles\\?inspiration=${picture.id}$`));
  // each bundle card's button is "Check dates" (brief 05b)
  await page.locator("article", { has: page.getByRole("heading", { name: "Little Moments" }) }).getByRole("link", { name: "Check dates" }).click();
  await expect(page).toHaveURL(new RegExp(`/book\\?bundle=little-moments&inspiration=${picture.id}$`));
  await expect(page.getByText(`You picked “${picture.title}”`)).toBeVisible();
  await pickTime(page, 5);
  await details(page, { firstName: "Rosa", mobile: "305-555-0133", email: "rosa.request@example.com", zip: "33139" });
  await send(page);
  await expect(page.getByRole("heading", { name: "Request sent, Rosa." })).toBeFocused();
  expect(posted.at(-1)).toMatchObject({ bundleId: "little-moments", inspiration: picture.id });
});

test("a due-date reservation's link: its bundle and kept price, details filled in, a day and time only (APIs faked)", async ({ page }) => {
  const token = "due-token-0123456789abcdefghijklmnopqrstuv";
  await page.route("**/api/booking/due?*", (r) =>
    r.fulfill({
      json: {
        due: { reference: "TH-D-20261101-0001", bundleId: "our-little-story", bundleName: "Our Little Story", dueDate: "2026-12-20", babyCount: 1, bundlePriceCents: 24900, regularPriceCents: 29900, offerLabel: "Thanksgiving Offer", depositPaidCents: 5000, backdrops: [], discountCode: null, contact: { parentName: "Lucía Gómez", email: "lucia@example.com", phone: "(786) 555-0199", street: "", unit: "", city: "", zip: "33139" } },
      },
    }),
  );
  // every day open at 9:00 (no real hold is made: the request below is faked too)
  await page.route("**/api/booking/availability?*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    const days = [];
    for (let d = new Date(`${q.get("from")}T12:00:00Z`); d <= new Date(`${q.get("to")}T12:00:00Z`); d = new Date(d.getTime() + 864e5)) {
      const date = d.toISOString().slice(0, 10);
      days.push({ date, slots: [{ id: `${date}T09:00`, date, start: "09:00", end: "11:00", label: "9:00 AM" }] });
    }
    return r.fulfill({ json: { days } });
  });
  let body: Record<string, unknown> | null = null;
  await page.route("**/api/booking/request", (r) => {
    body = r.request().postDataJSON() as Record<string, unknown>;
    return r.fulfill({ status: 201, json: { request: { reference: "TH-R-1", firstName: "Lucía", mobile: "(786) 555-0199", type: "date", slot: body.slot } } });
  });
  await page.goto(`/book?bundle=our-little-story&due=${token}`);
  await expect(page.getByText("Your due-date reservation")).toBeVisible();
  await expect(page.getByText("Pick a day and time for Our Little Story. Your price ($249) is kept.")).toBeVisible();
  await expect(page.getByText("Your $50 deposit is already paid, so there's nothing to pay now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Not born yet" })).toHaveCount(0);
  await pickTime(page, 0);
  await page.getByRole("button", { name: "Next: your details" }).click();
  await hydrated(page, "#request-firstName");
  await expect(page.locator("#request-firstName")).toHaveValue("Lucía");
  await expect(page.locator("#request-email")).toHaveValue("lucia@example.com");
  await expect(page.getByText("Nothing to pay now", { exact: false })).toBeVisible();
  await send(page);
  await expect(page.getByRole("heading", { name: "Request sent, Lucía." })).toBeFocused();
  expect(body).toMatchObject({ type: "date", bundleId: "our-little-story", dueToken: token, firstName: "Lucía", mobile: "(786) 555-0199", zip: "33139" });
});

/** Meta's Pixel is off in tests: a stand-in `fbq` records what our code would send. sms:/tel: taps stay on the page. */
async function recordPixel(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { fbq: (...a: unknown[]) => void; __fbq: unknown[][] };
    w.__fbq = [];
    w.fbq = (...a: unknown[]) => void w.__fbq.push(a);
    window.addEventListener("click", (e) => (e.target as Element | null)?.closest?.('a[href^="sms:"], a[href^="tel:"]') && e.preventDefault());
  });
  return () => page.evaluate(() => (window as unknown as { __fbq: unknown[][] }).__fbq);
}

test("brief 03: one Lead per person (browser, same id as the server), Contact on a text tap", async ({ page }) => {
  const calls = await recordPixel(page);
  const who = { firstName: "Lea", mobile: `(305) 555-${String(1000 + Math.floor(Math.random() * 8999))}`, email: `lead.${test.info().project.name}.${Date.now()}@example.com`, zip: "33139" };
  await page.goto("/book?bundle=little-moments&utm_source=meta&th_ad=1&th_adset=2&th_campaign=3");
  await hydrated(page, "#request-title");
  await page.getByRole("button", { name: "Not born yet" }).click();
  await page.fill("#request-due", new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10));
  await details(page, who);
  const answer = page.waitForResponse((r) => r.url().endsWith("/api/booking/request"));
  await send(page);
  const body = (await (await answer).json()) as { request: { reference: string }; lead: boolean };
  await expect(page.getByRole("heading", { name: "Request sent, Lea." })).toBeVisible();
  expect(body.lead).toBe(true);
  expect((await calls()).filter((c) => c[1] === "Lead")).toEqual([["track", "Lead", { content_name: "request", content_ids: ["little-moments"], lead_source: "website" }, { eventID: body.request.reference }]]);
  // Contact: the tap-to-text number on the Request sent screen
  await page.getByRole("link", { name: "(786) 222-7194" }).click();
  expect((await calls()).filter((c) => c[1] === "Contact")).toEqual([["track", "Contact", { content_name: "text" }]]);
  // the same person again (same email) within 30 days: the request is saved, no Lead
  const again = await page.request.post("/api/booking/request", { data: { clientId: `again-${Date.now()}`, locale: "en", type: "due_date", bundleId: "little-moments", babyCount: 1, dueDate: new Date(Date.now() + 41 * 864e5).toISOString().slice(0, 10), firstName: "Lea", mobile: "(786) 555-0101", email: who.email, zip: "33139", textConsent: false, elapsedMs: 9000 } });
  expect(again.status()).toBe(201);
  expect(((await again.json()) as { lead: boolean }).lead).toBe(false);
});

test("brief 03: no Pixel calls on a page whose link carries a secret token", async ({ page }) => {
  const calls = await recordPixel(page);
  const booking = { reference: "TH-20261201-0001", bundleId: "little-moments", bundleName: "Little Moments", date: "2026-12-01", start: "09:00", end: "10:00", parentFirstName: "Ana", status: "active", canCancel: false, noticeHours: 48 };
  await page.route("**/api/booking/cancel*", (r) => r.fulfill({ json: { booking } }));
  await page.goto("/cancel?t=secret-token-0123456789abcdef");
  await page.getByRole("link", { name: /Text us at/ }).click();
  expect(await calls()).toEqual([]);
});

test("the bundles page's 'Not born yet? Book with your due date' line opens /book on the due date (owner, Nov 16)", async ({ page }) => {
  await page.goto("/bundles");
  const cta = page.locator('main a[href="/book?when=due"]').first();
  await expect(cta).toBeVisible();
  await cta.click();
  await expect(page).toHaveURL(/\/book\?when=due$/);
  await expect(page.getByRole("button", { name: "Not born yet" })).toHaveAttribute("aria-pressed", "true");
  // no bundle in the link: they choose one, then the due date
  await hydrated(page, "#request-title");
  await page.getByRole("radio", { name: /^Little Moments/ }).check();
  await expect(page.locator("#request-due")).toBeVisible();
});

test("the menu's Book opens /book (owner, Nov 16)", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("header nav a", { hasText: /^Book$/ })).toHaveAttribute("href", "/book");
});

test("a bundle card's link shows that pick with Change; Check dates (?compare=1) shows every bundle (owner, Nov 16)", async ({ page }) => {
  await page.goto("/book?bundle=little-moments");
  await hydrated(page, "#request-title");
  await expect(page.getByText("Your bundle")).toBeVisible();
  await expect(page.getByText(/Little Moments · \$/)).toBeVisible();
  await expect(page.locator('main fieldset input[type="radio"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.locator('main fieldset input[type="radio"]')).toHaveCount(4);
  await expect(page.getByRole("radio", { name: /Little Moments/ })).toBeChecked();

  await page.goto("/book?bundle=our-little-story&compare=1");
  await expect(page.locator('main fieldset input[type="radio"]')).toHaveCount(4);
  await expect(page.getByRole("radio", { name: /Our Little Story/ })).toBeChecked();
});
