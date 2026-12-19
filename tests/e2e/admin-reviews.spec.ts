import { expect, test } from "@playwright/test";
import type { WebsiteReview } from "@/lib/reviews/public";
import { signedInAdmin } from "./fixtures/admin";

// Settings → Reviews on the website (owner, Dec 19): he chooses the quote at the top of the English and the Spanish pages.
const review = (over: Partial<WebsiteReview>): WebsiteReview => ({
  reference: "TH-1",
  parentName: "Gabriela Ruiz",
  rating: 5,
  body: "Me encantaron sus fotografías.",
  displayName: "Gabriela",
  lang: "es",
  at: "2026-12-12T15:00:00.000Z",
  approved: true,
  top: [],
  ...over,
});

test("Settings: choose the top review for the English pages; the Spanish pages keep their newest", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await signedInAdmin(page);
  await page.route("**/api/admin/spanish", (route) => route.fulfill({ json: { enabled: true, published: true, issues: [] } }));
  let reviews = [
    review({}),
    review({ reference: "TH-2", parentName: "Linda Perez", displayName: "Linda", lang: "en", body: "We had such a wonderful experience.", at: "2026-12-10T15:00:00.000Z" }),
    review({ reference: "TH-3", parentName: "Alyssa Flores", displayName: "Alyssa F.", lang: "en", body: "So sweet and professional!", at: "2026-12-08T15:00:00.000Z" }),
  ];
  const sent: unknown[] = [];
  await page.route("**/api/admin/reviews", (route) => {
    if (route.request().method() === "POST") {
      const change = route.request().postDataJSON() as { reference: string; locale: "en" | "es"; on: boolean };
      sent.push(change);
      reviews = reviews.map((r) => ({ ...r, top: r.reference === change.reference && change.on ? [...r.top, change.locale] : r.top.filter((l) => l !== change.locale) }));
    }
    return route.fulfill({ json: { ready: true, reviews } });
  });
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Reviews on the website" })).toBeVisible();
  // until he chooses: the newest review in each language
  await expect(page.getByText("Top of the English pages: Linda (the newest in English, until you choose)")).toBeVisible();
  await expect(page.getByText("Top of the Spanish pages: Gabriela (the newest in Spanish, until you choose)")).toBeVisible();

  const alyssa = page.getByRole("listitem").filter({ hasText: "Alyssa F." });
  await alyssa.getByRole("button", { name: "Top of English pages" }).click();
  await expect(page.getByRole("status")).toHaveText("Alyssa F.'s review is at the top of the English pages.");
  await expect(page.getByText("Top of the English pages: Alyssa F.", { exact: true })).toBeVisible();
  await expect(alyssa.getByRole("button", { name: "✓ Top of English pages" })).toHaveAttribute("aria-pressed", "true");

  await alyssa.getByRole("button", { name: "✓ Top of English pages" }).click();
  await expect(page.getByRole("status")).toHaveText("Off the top of the English pages: the newest review in English is there now.");
  await expect(page.getByText("Top of the English pages: Linda (the newest in English, until you choose)")).toBeVisible();
  expect(sent).toEqual([
    { reference: "TH-3", locale: "en", on: true },
    { reference: "TH-3", locale: "en", on: false },
  ]);
});
