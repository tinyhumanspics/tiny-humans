import { expect, test } from "@playwright/test";
import type { GalleryBoard } from "@/lib/gallery/board-types";
import { signedInAdmin } from "./fixtures/admin";

// Families → Galleries (owner, Dec 19): every family's gallery in one list, sorted by what's next.
const board: GalleryBoard = {
  ready: true,
  items: [
    { reference: "TH-1", lane: "peek", title: "Baby Ana", parentName: "Ana Ruiz", bundleName: "Little Moments", sessionDate: "2026-12-17", detail: "Shoot Dec 17", tag: null, urgent: false, editor: null },
    { reference: "TH-2", lane: "edit", title: "Baby Mateo", parentName: "Maria Lopez", bundleName: "Our Little Story", sessionDate: "2026-12-05", detail: "25 photos · due Dec 15", tag: "4 days late", urgent: true, editor: "Sebas" },
    { reference: "TH-3", lane: "ready", title: "Baby Leo", parentName: "Laura Diaz", bundleName: "Our Family Story", sessionDate: "2026-12-06", detail: "20 of 20 in Finished pictures", tag: null, urgent: false, editor: null },
    { reference: "TH-4", lane: "delivered", title: "Baby Mia", parentName: "Sofia Perez", bundleName: "Little Moments", sessionDate: "2026-11-20", detail: "Open until Mar 1 · Paid", tag: null, urgent: false, editor: null },
  ],
};

test("Galleries: the lanes in order, each family a row that opens their gallery", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await signedInAdmin(page);
  await page.route("**/api/admin/galleries", (route) => route.fulfill({ json: board }));
  await page.goto("/admin/galleries");
  await expect(page.getByRole("heading", { name: "Galleries", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Send the sneak peek 1", "To edit 1", "Ready to deliver 1", "Delivered 1"]);
  const mateo = page.getByRole("link", { name: /Baby Mateo/ });
  await expect(mateo).toContainText("Maria Lopez · Our Little Story · Sebas");
  await expect(mateo).toContainText("25 photos · due Dec 15");
  await expect(mateo).toContainText("4 days late");
  await expect(mateo).toHaveAttribute("href", "/admin/galleries/TH-2");
  await expect(page.getByRole("link", { name: /Baby Ana/ })).toContainText("Send");
  await expect(page.getByRole("link", { name: /Baby Leo/ })).toContainText("Deliver");
});

test("Galleries without any yet, and without the database", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area");
  await signedInAdmin(page);
  let answer: GalleryBoard = { ready: true, items: [] };
  await page.route("**/api/admin/galleries", (route) => route.fulfill({ json: answer }));
  await page.goto("/admin/galleries");
  await expect(page.getByText("No galleries yet.")).toBeVisible();
  answer = { ready: false, items: [] };
  await page.reload();
  await expect(page.getByText("Galleries need the database.")).toBeVisible();
});
