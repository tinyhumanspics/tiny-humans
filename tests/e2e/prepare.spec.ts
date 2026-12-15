import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { BackdropView } from "@/lib/booking/backdrop-page";
import { hydrated } from "./fixtures/hydration";

/**
 * "Prepare for your session" (/backdrop?t=…, brief 02): a booking made from a request has its ZIP code only; the family
 * adds the street, gate notes, the baby's name, backdrops and the photo permission on one page. API faked (the real
 * save is checked against scripts/local-db + fake Outlook).
 */
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const view: BackdropView = {
  bundleId: "our-little-story",
  bundleName: "Our Little Story",
  date: "2026-12-01",
  start: "09:00",
  firstName: "Ana",
  setups: 2,
  picks: [],
  propsAllowed: 1,
  props: [],
  extraLook: null,
  paid: false,
  canChange: true,
  status: "active",
  home: { street: "", city: "", zip: "33139", accessNotes: "" },
  babyNames: [""],
  babyGenders: [""],
  photos: false,
};

test("Prepare for your session: home, baby's name, boy or girl, backdrops and photo permission in one save", async ({ page }) => {
  let sent: Record<string, unknown> | null = null;
  await page.route("**/api/booking/backdrop*", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { backdrop: view } });
    sent = route.request().postDataJSON() as Record<string, unknown>;
    const body = sent as { picks: string[]; props: string[]; home: { street: string; city: string; accessNotes: string }; babyNames: string[]; babyGenders: ("boy" | "girl" | "")[]; photos: boolean };
    return route.fulfill({ json: { backdrop: { ...view, picks: body.picks, props: body.props, home: { ...body.home, zip: "33139" }, babyNames: body.babyNames, babyGenders: body.babyGenders, photos: body.photos } } });
  });
  await page.goto("/backdrop?t=test-token-0123456789");
  await expect(page.getByRole("heading", { name: "Prepare for your session", level: 1 })).toBeVisible();
  await expect(page.getByText("Hi Ana! A few details for your Our Little Story session on Tuesday, December 1, 2026, 9:00 am.")).toBeVisible();
  await expect(page.getByText("ZIP code 33139. A different ZIP code? Text us at", { exact: false })).toBeVisible();
  await hydrated(page, "#prep-street");

  // the street is needed first
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Add your street address and city so we can find you.");
  expect(sent).toBeNull();

  await page.getByLabel("Street address (and apt or unit)").fill("1500 Bay Rd, Apt 4");
  await page.getByLabel("City").fill("Miami Beach");
  await page.getByLabel("Gate code, parking, anything we should know (optional)").fill("Gate 1234");
  await page.getByLabel("Baby's name (optional)").fill("Mia");
  // boy or girl (owner, Nov 19): optional
  await expect(page.getByLabel("Boy or girl (optional)")).toHaveValue("");
  await page.getByLabel("Boy or girl (optional)").selectOption({ label: "Girl" });
  // Our Little Story's second look (owner, Dec 15): Cozy Wrap first, then ONE prop; a second tap swaps it
  await expect(page.getByText("Cozy Wrap, our signature pose, is always your first look. For your second look, pick one prop.")).toBeVisible();
  const looks = page.getByRole("group", { name: "Your second look" });
  await expect(looks.getByRole("button")).toHaveCount(3);
  await looks.getByRole("button", { name: /Little Nest/ }).click();
  await looks.getByRole("button", { name: /Swing Time/ }).click();
  await expect(looks.getByRole("button", { name: /Swing Time/ })).toHaveAttribute("aria-pressed", "true");
  await expect(looks.getByRole("button", { name: /Little Nest/ })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("group", { name: "Choose your backdrops" }).getByRole("button").first().click();
  await page.getByRole("checkbox", { name: /feature our photos/ }).check();
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main").getByRole("status")).toHaveText("Saved! See you on Tuesday, December 1, 2026.");
  expect(sent).toEqual({ token: "test-token-0123456789", picks: ["blueAura"], props: ["swing"], home: { street: "1500 Bay Rd, Apt 4", city: "Miami Beach", accessNotes: "Gate 1234" }, babyNames: ["Mia"], babyGenders: ["girl"], photos: true });
});

test("an extra look (owner, Dec 15): a tap past the included prop asks first, $75 with 5 more photos", async ({ page }) => {
  let sent: { props: string[] } | null = null;
  const offered = { ...view, home: { street: "1500 Bay Rd", city: "Miami Beach", zip: "33139", accessNotes: "" }, extraLook: { priceCents: 7500, photos: 5, max: 2 } };
  await page.route("**/api/booking/backdrop*", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { backdrop: offered } });
    sent = route.request().postDataJSON() as { props: string[] };
    return route.fulfill({ json: { backdrop: { ...offered, props: sent.props } } });
  });
  await page.goto("/backdrop?t=test-token-0123456789");
  await hydrated(page, "#prep-street");
  const looks = page.getByRole("group", { name: "Your second look" });
  await looks.getByRole("button", { name: /Little Nest/ }).click();
  await expect(page.getByText("Want one more? Add another prop as an extra look: +$75, with 5 more photos.")).toBeVisible();

  // a second prop: asked first; "No" swaps it like before
  await looks.getByRole("button", { name: /Swing Time/ }).click();
  const ask = page.getByRole("alertdialog", { name: "Add Swing Time as an extra look?" });
  await expect(ask).toContainText("+$75, with 5 more photos. It's added to what you pay after your session.");
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
  await ask.getByRole("button", { name: "No, use it instead of Little Nest" }).click();
  await expect(looks.getByRole("button", { name: /Swing Time/ })).toHaveAttribute("aria-pressed", "true");
  await expect(looks.getByRole("button", { name: /Little Nest/ })).toHaveAttribute("aria-pressed", "false");

  // yes: both stay, and the extra shows with its price
  await looks.getByRole("button", { name: /Dreamland/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Yes, add it" }).click();
  await expect(page.getByText("Extra looks: 1 · +$75, with 5 more photos")).toBeVisible();
  await looks.getByRole("button", { name: /Little Nest/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Yes, add it" }).click();
  await expect(page.getByText("Extra looks: 2 · +$150, with 10 more photos")).toBeVisible();
  // tapping one again takes it off
  await looks.getByRole("button", { name: /Little Nest/ }).click();
  await expect(page.getByText("Extra looks: 1 · +$75, with 5 more photos")).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main").getByRole("status")).toHaveText("Saved! See you on Tuesday, December 1, 2026.");
  expect(sent!.props).toEqual(["swing", "bed"]);
});

test("the day before the session, the page says to text instead", async ({ page }) => {
  await page.route("**/api/booking/backdrop*", (route) => route.fulfill({ json: { backdrop: { ...view, canChange: false, picks: ["cream"], props: ["bed"] } } }));
  await page.goto("/backdrop?t=test-token-0123456789");
  await expect(page.getByText("Your session is very soon, so these details can't be changed online anymore.", { exact: false })).toBeVisible();
  await expect(page.getByText("Right now: Cream.")).toBeVisible();
  await expect(page.getByText("Right now: Dreamland (tiny bed).")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
});
