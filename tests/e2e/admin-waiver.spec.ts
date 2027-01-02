import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { LeadList } from "@/lib/leads/types";
import { waiverFacts } from "@/lib/waiver/facts";
import { FAMILY_WAIVER_VERSION, LIFESTYLE_WAIVER_VERSION, waiverSnapshot, WAIVER_VERSION } from "@/lib/waiver/text";
import type { SignedWaiver, WaiverContext } from "@/lib/waiver/types";
import { decodeSignature } from "@/lib/waiver/validation";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";
import { V3_SNAPSHOT } from "./fixtures/waiver-v3";

/** /admin → Leads → photo and video release: the iPad screen, the signed copy and the Leads buttons. APIs faked. */

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const REF = "TH-20261103-4821";
const IPAD = { width: 820, height: 1180 };

const CONTEXT: WaiverContext = {
  reference: REF,
  status: "confirmed",
  parentName: "Maria Morales",
  children: [{ name: "Sofia", age: "Newborn (1–2 weeks)" }],
  sessionDate: "2026-11-16",
  locale: "en",
  signed: null,
  kind: "baby",
  family: [],
};

const SIGNED: SignedWaiver = {
  id: "5d6e7f80-1111-4222-8333-944455556666",
  status: "signed",
  signedAt: "2026-11-16T15:42:00.000Z",
  signerName: "Maria Morales",
  relationship: "parent",
  uses: { portfolio: false, faceless: false, website: true, websiteFaceless: false, social: false, socialFaceless: false, ads: false, bts: true, btsFaceless: false, btsPhotos: false, film: false, personal: false },
  firstNameOk: true,
  language: "en",
  revokedAt: null,
  kind: "baby",
  reference: REF,
  familyName: "Maria Morales",
  children: CONTEXT.children,
  sessionDate: "2026-11-16",
  version: WAIVER_VERSION,
  snapshot: waiverSnapshot("en", waiverFacts(CONTEXT, "en")),
  sha256: "a".repeat(64),
  signature: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  revokeNote: null,
  bookingExists: true,
};

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area (iPad size set per test)");
  await signedInAdmin(page);
});

async function fakeWaiver(page: Page, context: WaiverContext = CONTEXT) {
  const posted: Record<string, unknown>[] = [];
  await page.route("**/api/admin/waiver?*", (route) => route.fulfill({ json: { context } }));
  await page.route("**/api/admin/waiver", (route) => {
    posted.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { saved: { id: SIGNED.id, signedAt: SIGNED.signedAt } } });
  });
  return posted;
}

/**
 * The portfolio, place by place (owner, Dec 16): `places` are the answers to tap (the website's, then Instagram's);
 * then every other choice a Yes or a No (owner, Nov 29: no tick boxes): Yes for the ones starting with `yes`, No for the
 * rest (the behind-the-scenes videos, whose answers have their own words, get No here).
 */
async function answer(page: Page, places: [string, string], yes: string[], [Y, N] = ["Yes", "No"]) {
  for (const p of places) await page.getByRole("radio", { name: p, exact: true }).check();
  const groups = page.locator("li").getByRole("radiogroup");
  for (const g of await groups.all()) {
    const words = await page.locator(`#${await g.getAttribute("aria-labelledby")}`).innerText();
    await g.getByText(yes.some((y) => words.startsWith(y)) ? Y : N, { exact: true }).click();
  }
}

async function sign(page: Page, label = "Sign here with your finger") {
  const pad = page.getByRole("img", { name: label });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(box.x + 40 + i * 12, box.y + 120 + Math.sin(i / 3) * 40, { steps: 2 });
  await page.mouse.up();
}

test("the parent reads, chooses, signs and taps Done; the owners tap Next back to Leads", async ({ page }) => {
  await page.setViewportSize(IPAD);
  const posted = await fakeWaiver(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { leads: [], counts: { all: 0, pending: 0, confirmed: 0, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 0, money: { unpaidCount: 0 } } }));
  await page.goto(`/admin/waiver/${REF}`);

  await expect(page.getByRole("heading", { name: "Photo and video release", level: 1 })).toBeVisible();
  await expect(page.getByText("Your little one: Sofia · The Morales family · Mon, Nov 16")).toBeVisible();
  // nothing to wander into: no site menu, no admin menu, no footer
  await expect(page.getByRole("link", { name: "Portfolio" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Owner area" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);

  // Done says what's missing
  const done = page.getByRole("button", { name: "Done", exact: true });
  await expect(done).toHaveAttribute("aria-disabled", "true");
  await done.click({ force: true }); // "not ready" for screen readers, but a tap still says what's missing
  await expect(page.getByText('To finish: an answer to each question, your name, tick "I agree", your signature.')).toBeVisible();
  expect(posted).toEqual([]);

  // what a yes means comes first: our promises, then the question; the website and Instagram (our portfolio too) are
  // answered apart (owner, Dec 16); nothing is picked for them
  const options = page.getByRole("radiogroup", { name: /^On (our website|Instagram)/ }).getByRole("radio");
  await expect(page.getByRole("radiogroup", { name: "On our website" }).getByRole("radio")).toHaveCount(3);
  await expect(page.getByRole("radiogroup", { name: "On Instagram, which we also use as our portfolio" }).getByRole("radio")).toHaveCount(3);
  await expect(page.getByText("Our portfolio is our website and our Instagram, and you can say yes to one and not the other.", { exact: false })).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1); // only "Parent", under About you
  await expect(page.getByText("Instagram and Facebook posts, Stories and Reels, with photos and videos from your session", { exact: false })).toBeVisible();
  const top = async (name: string) => (await page.getByRole("heading", { name }).boundingBox())!.y;
  expect(await top("What we promise")).toBeLessThan(await top("May we add your photos to our portfolio?"));
  expect(await top("On our website")).toBeLessThan(await top("On Instagram, which we also use as our portfolio"));

  // a Yes or No on the rest: "Yes to all" answers those (never the portfolio questions); a No changes one back
  await page.getByRole("button", { name: "Yes to all" }).click();
  await expect(page.getByRole("radio", { name: "Yes", exact: true, checked: true })).toHaveCount(2);
  // no yes to faces in the portfolio (yet): the behind-the-scenes videos get yes without faces (owner, Jan 1)
  await expect(page.getByRole("radio", { name: "Yes, but no faces", exact: true })).toBeChecked();
  for (const o of await options.all()) await expect(o).not.toBeChecked();
  // Done still says what's missing while a place has no answer
  await page.getByRole("radio", { name: "Yes, on your website", exact: true }).check();
  await expect(page.getByRole("button", { name: "Done", exact: true })).toHaveAttribute("aria-disabled", "true");
  await answer(page, ["Yes, on your website", "No, not on Instagram"], ["Ads for Tiny Humans", "OK to use Sofia's first name"]);
  await expect(page.getByRole("radio", { name: "No", exact: true, checked: true })).toHaveCount(2);
  await page.getByLabel("Your full name").fill("Maria Morales");
  await page.getByLabel("I've read this and I agree.").check();
  await sign(page);
  await expect(page.getByRole("button", { name: "Done", exact: true })).toHaveAttribute("aria-disabled", "false");

  await page.evaluate(() => document.fonts.ready);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);

  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you, Maria!" })).toBeFocused();
  await expect(page.getByText("You're all set. Please hand the iPad back to Adri or Alo.")).toBeVisible();
  expect(posted).toHaveLength(1);
  const body = posted[0];
  expect(body).toMatchObject({
    reference: REF,
    version: WAIVER_VERSION,
    language: "en",
    uses: { website: true, websiteFaceless: false, social: false, socialFaceless: false, ads: true, bts: false, btsPhotos: false },
    firstNameOk: true,
    signerName: "Maria Morales",
    relationship: "parent",
    agree: true,
  });
  expect(decodeSignature(String(body.signature))).not.toBeNull();

  await page.getByRole("button", { name: "Next →" }).click();
  await page.waitForURL("**/admin/leads");
  await expect(page.getByText(`Waiver saved for ${REF}. It's on the lead under Photo use.`)).toBeVisible();
});

test("behind-the-scenes videos: yes, yes without faces, or no; Yes to all shows faces only if the portfolio does (owner, Jan 1)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const posted = await fakeWaiver(page);
  await page.goto(`/admin/waiver/${REF}`);
  const videos = page.getByRole("radiogroup", { name: /^Behind-the-scenes videos/ });
  await expect(videos.getByRole("radio")).toHaveCount(3);
  await expect(videos.getByRole("radio", { checked: true })).toHaveCount(0);
  // on a phone the answers are one under the other, each easy to tap
  const boxes = await Promise.all((await videos.locator("label").all()).map(async (l) => (await l.boundingBox())!));
  expect(boxes[1].y).toBeGreaterThanOrEqual(boxes[0].y + 44);
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("radio", { name: "Yes, on your website", exact: true }).check();
  await page.getByRole("button", { name: "Yes to all" }).click();
  await expect(videos.getByRole("radio", { name: "Yes, faces are OK" })).toBeChecked();
  // a private family can still say yes to the videos without faces
  await answer(page, ["No, not on your website", "No, not on Instagram"], []);
  await page.getByLabel("Your full name").fill("Maria Morales");
  await page.getByLabel("I've read this and I agree.").check();
  await sign(page);
  await expect(page.getByRole("button", { name: "Done: keep our photos private" })).toBeVisible();
  await videos.getByText("Yes, but no faces", { exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you, Maria!" })).toBeFocused();
  expect(posted[0]).toMatchObject({ version: WAIVER_VERSION, uses: { website: false, websiteFaceless: false, social: false, socialFaceless: false, ads: false, bts: false, btsFaceless: true, btsPhotos: false } });

  // the signed copy says it too
  await page.route(`**/api/admin/waiver/${SIGNED.id}`, (route) => route.fulfill({ json: { waiver: { ...SIGNED, uses: { ...SIGNED.uses, bts: false, btsFaceless: true } } } }));
  await page.goto(`/admin/waiver/signed/${SIGNED.id}`);
  await expect(page.getByText(`${REF} · Website, BTS videos (NO FACE)`)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Behind-the-scenes videos" })).toHaveText(/Yes, but no faces$/);
});

test("Our Family Story gets the family release: everyone in the photos, their first names, its own version (owner, Nov 11)", async ({ page }) => {
  await page.setViewportSize(IPAD);
  const posted = await fakeWaiver(page, { ...CONTEXT, kind: "family", family: [{ role: "mom", name: "Maria" }, { role: "brother", name: "Leo" }, { role: "grandma" }] });
  await page.goto(`/admin/waiver/${REF}`);
  await expect(page.getByRole("heading", { name: "Family photo and video release", level: 1 })).toBeVisible();
  await expect(page.getByText("Your tiny movie", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Your little one: Sofia · Also in the photos: Maria (Mom), Leo (Brother), Grandma · The Morales family · Mon, Nov 16")).toBeVisible();
  await expect(page.getByText("For the other people in the photos, I confirm that each adult agreed to this release", { exact: false })).toBeVisible();
  await answer(page, ["Yes, on your website, but without our faces", "Yes, on Instagram, but without our faces"], ["OK to use first names"]);
  await page.getByLabel("Your full name").fill("Maria Morales");
  await page.getByLabel("I've read this and I agree.").check();
  await sign(page);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you, Maria!" })).toBeFocused();
  expect(posted[0]).toMatchObject({ version: FAMILY_WAIVER_VERSION, firstNameOk: true, uses: { website: false, websiteFaceless: true, social: false, socialFaceless: true, ads: false, bts: false, btsPhotos: false } });
  // Spanish too
  await page.goto(`/admin/waiver/${REF}`);
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: "Autorización de fotos y videos familiares", level: 1 })).toBeVisible();
  await expect(page.getByText("Tu pequeño: Sofia · También en las fotos: Maria (Mamá), Leo (Hermano), Abuela · Familia Morales", { exact: false })).toBeVisible();
});

test("Tiny Life at Home gets its own release: its own title and version, the family release's choices, no tiny movie (owner, Nov 28; Dec 20)", async ({ page }) => {
  await page.setViewportSize(IPAD);
  const posted = await fakeWaiver(page, { ...CONTEXT, kind: "lifestyle", family: [{ role: "mom", name: "Maria" }] });
  await page.goto(`/admin/waiver/${REF}`);
  await expect(page.getByRole("heading", { name: "Tiny Life at Home photo and video release", level: 1 })).toBeVisible();
  await expect(page.getByText("tiny movie", { exact: false })).toHaveCount(0);
  await answer(page, ["No, not on your website", "No, not on Instagram"], ["Behind-the-scenes photos"]);
  await page.getByLabel("Your full name").fill("Maria Morales");
  await page.getByLabel("I've read this and I agree.").check();
  await sign(page);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you, Maria!" })).toBeFocused();
  expect(posted[0]).toMatchObject({ version: LIFESTYLE_WAIVER_VERSION, uses: { website: false, websiteFaceless: false, social: false, socialFaceless: false, ads: false, bts: false, btsPhotos: true } });
  expect(posted[0].uses).not.toHaveProperty("film");
  await page.goto(`/admin/waiver/${REF}`);
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: "Autorización de fotos y videos de Tiny Life at Home", level: 1 })).toBeVisible();
  await expect(page.getByText("película", { exact: false })).toHaveCount(0);
});

test("Español: the whole form switches; No on every choice keeps photos private", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const posted = await fakeWaiver(page);
  await page.goto(`/admin/waiver/${REF}`);
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByRole("heading", { name: "Autorización de fotos y videos", level: 1 })).toBeVisible();
  await expect(page.getByText("Tu pequeño: Sofia · Familia Morales", { exact: false })).toBeVisible();
  // private: ads and the first name have nothing to use, so they go away
  await expect(page.getByText("Anuncios de Tiny Humans", { exact: false })).toBeVisible();
  await answer(page, ["No, en su sitio web no", "No, en Instagram no"], [], ["Sí", "No"]);
  await expect(page.getByText("Anuncios de Tiny Humans", { exact: false })).toHaveCount(0);
  await expect(page.getByText("primer nombre de Sofia", { exact: false })).toHaveCount(0);
  await page.getByLabel("Tu nombre completo").fill("María Morales");
  await page.getByText("Tutor legal", { exact: true }).click();
  await page.getByLabel("Lo leí y estoy de acuerdo.").check();
  await sign(page, "Firma aquí con tu dedo");
  await page.getByRole("button", { name: "Listo: mantener nuestras fotos privadas" }).click();
  await expect(page.getByRole("heading", { name: "¡Gracias, María!" })).toBeVisible();
  await expect(page.getByText("Entendido: tus fotos se quedan privadas.", { exact: false })).toBeVisible();
  expect(posted[0]).toMatchObject({ language: "es", relationship: "guardian", uses: { website: false, websiteFaceless: false, social: false, socialFaceless: false, ads: false, bts: false, btsPhotos: false }, firstNameOk: false });
});

test("Cancel takes two taps and goes back to Leads without saving", async ({ page }) => {
  await page.setViewportSize(IPAD);
  const posted = await fakeWaiver(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { leads: [], counts: { all: 0, pending: 0, confirmed: 0, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 0, money: { unpaidCount: 0 } } }));
  await page.goto(`/admin/waiver/${REF}`);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/waiver/${REF}$`));
  await page.getByRole("button", { name: "Tap again to cancel" }).click();
  await page.waitForURL("**/admin/leads");
  expect(posted).toEqual([]);
});

test("a Yes to ads or first names doesn't stay if they then say No in both places", async ({ page }) => {
  await page.setViewportSize(IPAD);
  const posted = await fakeWaiver(page);
  await page.goto(`/admin/waiver/${REF}`);
  await answer(page, ["Yes, on your website", "No, not on Instagram"], ["Ads for Tiny Humans", "OK to use Sofia's first name"]);
  await page.getByRole("radio", { name: "No, not on your website", exact: true }).check();
  await page.getByLabel("Your full name").fill("Maria Morales");
  await page.getByLabel("I've read this and I agree.").check();
  await sign(page);
  await page.getByRole("button", { name: "Done: keep our photos private" }).click();
  await expect(page.getByText("Got it: we'll keep your photos private.", { exact: false })).toBeVisible();
  expect(posted[0]).toMatchObject({ uses: { website: false, websiteFaceless: false, social: false, socialFaceless: false, ads: false, bts: false, btsPhotos: false }, firstNameOk: false });
});

test("a copy signed before Dec 13 keeps its own words and order: a Yes or No on each place, no portfolio question", async ({ page }) => {
  const old: SignedWaiver = { ...SIGNED, version: V3_SNAPSHOT.version, snapshot: V3_SNAPSHOT, uses: { ...SIGNED.uses, portfolio: false, website: true, social: true } };
  await page.route(`**/api/admin/waiver/${SIGNED.id}`, (route) => route.fulfill({ json: { waiver: old } }));
  await page.goto(`/admin/waiver/signed/${SIGNED.id}`);
  await expect(page.getByText(`${REF} · Website, IG + FB, BTS videos`)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Our website and online portfolio" })).toHaveText(/portfolio \(tinyhumans\.photography\)Yes$/);
  await expect(page.getByText("May we add your photos", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Your answer")).toHaveCount(0);
  const heads = await page.getByRole("heading", { level: 2 }).allInnerTexts();
  expect(heads).toEqual(["Where we may share them", "Your baby's name", "What we promise", "The fine print", "About you"]);
});

test("the signed copy: their answer for the website and for Instagram, Yes or No on the rest (nothing crossed out), the signature, when, version and language", async ({ page }) => {
  await page.route(`**/api/admin/waiver/${SIGNED.id}`, (route) => route.fulfill({ json: { waiver: SIGNED } }));
  await page.goto(`/admin/waiver/signed/${SIGNED.id}`);
  await expect(page.getByText("Signed waiver · Maria Morales")).toBeVisible();
  await expect(page.getByText(`${REF} · Website, BTS videos`)).toBeVisible();
  await expect(page.getByText("Your answer")).toHaveCount(2);
  await expect(page.getByRole("listitem").filter({ hasText: /^Yes, on your websitePhotos/ })).toHaveText(/Your answer$/);
  await expect(page.getByRole("listitem").filter({ hasText: "No, not on Instagram" })).toHaveText(/Your answer$/);
  await expect(page.getByRole("listitem").filter({ hasText: /^Yes, on Instagram/ }).first()).not.toHaveText(/Your answer$/);
  await expect(page.getByRole("listitem").filter({ hasText: "Ads for Tiny Humans" })).toHaveText(/aboveNo$/);
  await expect(page.getByRole("listitem").filter({ hasText: "OK to use Sofia's first name" })).toHaveText(/captionsYes$/);
  await expect(page.getByText("Ads for Tiny Humans on Instagram and Facebook", { exact: false })).not.toHaveCSS("text-decoration-line", "line-through");
  await expect(page.getByRole("img", { name: "Signature of Maria Morales" })).toBeVisible();
  await expect(page.getByText(`Nov 16, 2026, 10:42 AM (Miami time) · ${WAIVER_VERSION} · Signed in English`, { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  // read-only: nothing on the page can change it
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
});

test("Leads: Waiver signature until signed, then ✓ Signed waiver + Sign a new waiver (owner, Nov 11)", async ({ page }) => {
  const signedLead = { ...noDepositLead, reference: "TH-20261008-SIGN", parentName: "Paula Signed", waiver: { ...SIGNED } };
  const familyLead = { ...noDepositLead, reference: "TH-20261008-FAMS", parentName: "Family Story", bundleName: "Our Family Story", waiverKind: "family" as const };
  const familySigned = { ...noDepositLead, reference: "TH-20261008-FAMD", parentName: "Rosa Familia", waiverKind: "family" as const, waiver: { ...SIGNED, id: "6e7f8091-1111-4222-8333-944455556666", kind: "family" as const } };
  const cancelled = { ...noDepositLead, reference: "TH-20261008-GONE", parentName: "Cancelled Family", status: "cancelled" as const };
  const list: LeadList = { leads: [noDepositLead, signedLead, familyLead, familySigned, cancelled], counts: { all: 5, pending: 0, confirmed: 4, rescheduled: 0, cancelled: 1, completed: 0, past: 0, not_paid: 0 }, total: 5, money: { unpaidCount: 0 } };
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: list }));
  await page.goto("/admin/leads");

  // not signed yet: "Waiver signature" (Our Family Story: "Family waiver signature"); none on a cancelled booking
  await expect(page.getByRole("link", { name: "Waiver signature", exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Waiver signature", exact: true })).toHaveAttribute("href", "/admin/waiver/TH-20261008-TEST");
  await expect(page.getByRole("link", { name: "Family waiver signature" })).toHaveAttribute("href", "/admin/waiver/TH-20261008-FAMS");
  // signed: the button becomes "✓ Signed waiver" (the signed copy), with "Sign a new waiver" next to it
  const signed = page.getByRole("listitem").filter({ hasText: "Paula Signed" });
  await expect(signed.getByRole("link", { name: "✓ Signed waiver" })).toHaveAttribute("href", `/admin/waiver/signed/${SIGNED.id}`);
  await expect(signed.getByRole("link", { name: "Sign a new waiver" })).toHaveAttribute("href", "/admin/waiver/TH-20261008-SIGN");
  await expect(signed.getByText("Photo waiver signed ✓", { exact: false })).toContainText("Website, BTS videos");
  const fam = page.getByRole("listitem").filter({ hasText: "Rosa Familia" });
  await expect(fam.getByRole("link", { name: "✓ Signed family waiver" })).toBeVisible();
  await expect(fam.getByText("Family photo waiver signed ✓", { exact: false })).toBeVisible();

  await signed.getByRole("button", { name: "View details" }).click();
  await page.getByRole("tab", { name: /^Waiver/ }).click();
  await expect(signed.getByText(/Waiver signed .*: Website, BTS videos · first name OK/)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(scan.violations).toEqual([]);
});
