import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { LeadList } from "@/lib/leads/types";
import { WAIVER_VERSION } from "@/lib/waiver/text";
import type { ResignView, WaiverContext, WaiverSummary } from "@/lib/waiver/types";
import { decodeSignature } from "@/lib/waiver/validation";
import { noDepositLead, signedInAdmin } from "./fixtures/admin";

/** The re-sign link (owner, Nov 29): the Leads line, and the family signing the current release at home. APIs faked. */

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const REF = "TH-20261128-RSGN";
const LINK = `/waiver/sign?b=${REF}&s=${"x".repeat(22)}`;

const CONTEXT: WaiverContext = {
  reference: REF,
  status: "confirmed",
  parentName: "Lucia Prueba",
  children: [{ name: "Mateo", age: "Newborn (1–2 weeks)" }],
  sessionDate: "2026-11-28",
  locale: "es",
  signed: null,
  kind: "baby",
  family: [],
};

const OLD: WaiverSummary = {
  id: "5d6e7f80-3333-4222-8333-944455556666",
  status: "signed",
  signedAt: "2026-11-28T17:00:00.000Z",
  signerName: "Lucia Prueba",
  relationship: "parent",
  uses: { portfolio: false, faceless: false, website: true, websiteFaceless: false, social: true, socialFaceless: false, ads: false, bts: true, btsFaceless: false, btsPhotos: false, film: false, personal: false },
  firstNameOk: true,
  language: "es",
  revokedAt: null,
  kind: "baby",
  version: "Photo and video release v2 (draft, Nov 2026)",
};

/** The family's page: GET answers `view` (404 = not valid); POST records what Done sends and answers `posted`. */
async function fakeLink(page: Page, view: ResignView, after: "saved" | "signed" = "saved") {
  const posted: Record<string, unknown>[] = [];
  await page.route("**/api/waiver/sign?*", (route) => route.fulfill(view.state === "invalid" ? { status: 404, json: view } : { json: view }));
  await page.route("**/api/waiver/sign", (route) => {
    posted.push(route.request().postDataJSON());
    return route.fulfill(after === "saved" ? { status: 201, json: { saved: { id: "5d6e7f80-4444-4222-8333-944455556666", signedAt: "2026-11-30T15:00:00.000Z" } } } : { status: 409, json: { state: "signed" } });
  });
  return posted;
}

async function sign(page: Page, label: string) {
  const pad = page.getByRole("img", { name: label });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(box.x + 30 + i * Math.min(12, (box.width - 60) / 30), box.y + box.height / 2 + Math.sin(i / 3) * 30, { steps: 2 });
  await page.mouse.up();
}

test.describe("the family's page", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name === "android-chrome", "iPhone and computer cover the family's page");
  });

  test("opens in their language, no owner buttons, no Pixel; Done saves through the link and ends on “thank you, we emailed your copy”", async ({ page }) => {
    const pixel: string[] = [];
    page.on("request", (r) => /facebook\.(net|com)/.test(r.url()) && pixel.push(r.url()));
    const posted = await fakeLink(page, { state: "open", context: CONTEXT });
    await page.goto(LINK);

    await expect(page.getByRole("heading", { name: "Autorización de fotos y videos", level: 1 })).toBeVisible();
    await expect(page.getByText("Para Adri y Alo")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Portfolio" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "English" })).toBeVisible();

    await page.getByRole("radio", { name: "Sí, en su sitio web", exact: true }).check();
    await page.getByRole("radio", { name: "Sí, en Instagram", exact: true }).check();
    await page.getByRole("button", { name: "Sí a todo" }).click();
    // "Sí a todo" answers the Yes or No choices; the baby's first name is its own question
    await page.getByRole("radiogroup").last().getByText("Sí", { exact: true }).click();
    await page.getByLabel("Tu nombre completo").fill("Lucía Prueba");
    await page.getByLabel("Lo leí y estoy de acuerdo.").check();
    await sign(page, "Firma aquí con tu dedo");
    await page.evaluate(() => document.fonts.ready);
    const scan = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
    expect(scan.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

    await page.getByRole("button", { name: "Listo", exact: true }).click();
    await expect(page.getByRole("heading", { name: "¡Gracias, Lucía!" })).toBeFocused();
    await expect(page.getByText("Todo listo. Te enviamos por correo una copia de lo que firmaste.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Siguiente →" })).toHaveCount(0);
    expect(posted).toHaveLength(1);
    expect(posted[0].s).toBe("x".repeat(22));
    expect(posted[0].sign).toMatchObject({ reference: REF, version: WAIVER_VERSION, language: "es", signerName: "Lucía Prueba", agree: true });
    expect(decodeSignature(String((posted[0].sign as { signature: string }).signature))).not.toBeNull();
    expect(pixel).toEqual([]);
  });

  test("reopened after signing: “you already signed the new release”, no form", async ({ page }) => {
    await fakeLink(page, { state: "signed", locale: "es" });
    await page.goto(LINK);
    await expect(page.getByText("Gracias, ya firmaste la nueva autorización.")).toBeVisible();
    await expect(page.getByRole("radiogroup")).toHaveCount(0);
  });

  test("opened from their gallery (the second ask, owner, Dec 13): in the gallery's language, with a way back to their photos", async ({ page }) => {
    await fakeLink(page, { state: "open", context: CONTEXT });
    await page.goto(`${LINK}&gallery=en`);
    await expect(page.getByRole("heading", { name: "Photo and video release", level: 1 })).toBeVisible();
    const back = page.getByRole("link", { name: "Back to your photos" });
    await expect(back).toHaveAttribute("href", "/gallery");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.getByRole("radio", { name: "Yes, on your website, but without our baby's face" }).check();
    await page.getByRole("radio", { name: "No, not on Instagram" }).check();
    await page.getByRole("button", { name: "Yes to all" }).click();
    await page.getByRole("radiogroup").last().getByText("No", { exact: true }).click();
    await page.getByLabel("Your full name").fill("Lucia Prueba");
    await page.getByLabel("I've read this and I agree.").check();
    await sign(page, "Sign here with your finger");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Thank you, Lucia!" })).toBeFocused();
    await expect(back).toBeVisible();
    await page.goto(`${LINK}&gallery=es`);
    await expect(page.getByRole("link", { name: "Volver a tus fotos" })).toHaveAttribute("href", "/es/gallery");
  });

  test("signed meanwhile (another tab): Done shows “already signed” instead of saving twice", async ({ page }) => {
    await fakeLink(page, { state: "open", context: { ...CONTEXT, locale: "en" } }, "signed");
    await page.goto(LINK);
    await page.getByRole("radio", { name: "Yes, on your website", exact: true }).check();
    await page.getByRole("radio", { name: "Yes, on Instagram", exact: true }).check();
    await page.getByRole("button", { name: "Yes to all" }).click();
    await page.getByRole("radiogroup").last().getByText("No", { exact: true }).click();
    await page.getByLabel("Your full name").fill("Lucia Prueba");
    await page.getByLabel("I've read this and I agree.").check();
    await sign(page, "Sign here with your finger");
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByText("Thanks, you already signed the new release.")).toBeVisible();
  });

  test("a link that isn't valid (or a cancelled booking): how to reach us, in English and Spanish, nothing about the booking", async ({ page }) => {
    await fakeLink(page, { state: "invalid" });
    await page.goto(LINK);
    await expect(page.getByText(/^This link isn't valid\. Text us at /)).toBeVisible();
    await expect(page.getByText(/^Este enlace no es válido\. Escríbenos al /)).toBeVisible();
    await expect(page.getByRole("radiogroup")).toHaveCount(0);
  });
});

test("Leads: an older release shows “New release to sign” with the link; once signed, the new waiver and no line", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await signedInAdmin(page);
  const url = `https://www.tinyhumans.photography${LINK}`;
  const older = { ...noDepositLead, reference: REF, parentName: "Lucia Prueba", waiver: OLD, waiverResignUrl: url };
  const current = { ...noDepositLead, reference: "TH-20261128-CURR", parentName: "Current Family", waiver: { ...OLD, id: "5d6e7f80-5555-4222-8333-944455556666", version: WAIVER_VERSION }, waiverResignUrl: null };
  let leads = [older, current];
  await page.route("**/api/admin/leads?*", (route) => {
    const list: LeadList = { leads, counts: { all: 2, pending: 0, confirmed: 2, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 2, money: { unpaidCount: 0 } };
    return route.fulfill({ json: list });
  });
  await page.goto("/admin/leads");

  const card = page.getByRole("listitem").filter({ hasText: "Lucia Prueba" });
  await expect(card.getByText("New release to sign:")).toBeVisible();
  await expect(card.getByLabel("Link to sign the new release")).toHaveValue(url);
  await expect(card.getByRole("button", { name: "Copy", exact: true })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Current Family" }).getByText("New release to sign:")).toHaveCount(0);

  // after they sign: the lead's active release is the current one, so the line is gone
  leads = [{ ...older, waiver: { ...OLD, id: "5d6e7f80-4444-4222-8333-944455556666", version: WAIVER_VERSION, signedAt: "2026-11-30T15:00:00.000Z" }, waiverResignUrl: null }, current];
  await page.reload();
  await expect(card.getByRole("link", { name: "✓ Signed waiver" })).toHaveAttribute("href", "/admin/waiver/signed/5d6e7f80-4444-4222-8333-944455556666");
  await expect(card.getByText("New release to sign:")).toHaveCount(0);
});
