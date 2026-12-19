import { expect, test, type Page } from "@playwright/test";
import type { PersonSummary } from "@/lib/admin/people-client";
import { createSessionToken } from "@/lib/admin/session-token";
import { signedInAdmin } from "./fixtures/admin";

// People who can sign in (owner, Dec 18: his brother edits the photos). The test build has no database: the real
// server part checks sign-in and who may do what; the list itself is faked.
const PASSWORD = process.env.ADMIN_PASSWORD ?? "playwright-local-password";
const ownerOnly = (testInfo: { project: { name: string } }) => test.skip(testInfo.project.name !== "desktop-chrome", "One browser covers the owner area (WebKit drops the Secure cookie on http://localhost).");

test("sign in with email and password: the owner's password works with his email; People waits for its database update", async ({ page, baseURL }, testInfo) => {
  ownerOnly(testInfo);
  const origin = new URL(baseURL!).origin;
  // signed out: nobody's list, and a link with a short password is refused before anything else
  expect((await page.request.get("/api/admin/people")).status()).toBe(401);
  const short = await page.request.post("/api/admin/people/join", { headers: { origin }, data: { token: "x".repeat(43), password: "short" } });
  expect(short.status()).toBe(400);
  expect(await short.json()).toEqual({ error: "At least 10 characters." });

  await page.goto("/admin/settings");
  await expect(page.getByText("Sign in with your email and password.")).toBeVisible();
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That email or password isn't right." })).toBeVisible();
  await page.getByLabel("Email").fill("adrian@example.com");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "People who can sign in" })).toBeVisible();
  await expect(page.getByText("Adding people needs a one-time database update (migration 0072). It runs with the next deploy.")).toBeVisible();
  expect(await (await page.request.get("/api/admin/session")).json()).toMatchObject({ authenticated: true, person: null });
  expect(await (await page.request.get("/api/admin/people")).json()).toEqual({ ready: false, people: [] });
});

const person = (over: Partial<PersonSummary> = {}): PersonSummary => ({ id: "0b9f6c1e-7a2d-4c3b-9e8f-112233445566", name: "Sam Editor", email: "sam@example.com", state: "active", linkExpiresAt: null, lastSignInAt: "2026-12-18T15:00:00.000Z", createdAt: "2026-12-18T14:00:00.000Z", ...over });

async function settings(page: Page) {
  await signedInAdmin(page);
  await page.route("**/api/admin/spanish", (route) => route.fulfill({ json: { enabled: false, published: false, issues: [] } }));
  await page.route("**/api/admin/client-gallery/settings", (route) => route.fulfill({ json: { enabled: true, databaseConfigured: true } }));
  await page.route("**/api/admin/passkeys", (route) => route.fulfill({ json: { ready: true, passkeys: [] } }));
}

test("Settings → People: add someone (their link is emailed, and can be copied or texted), a new link, and Remove", async ({ page, context }, testInfo) => {
  ownerOnly(testInfo);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await settings(page);
  const sent: unknown[] = [];
  let people: PersonSummary[] = [];
  const url = "https://www.tinyhumans.photography/admin/join/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
  await page.route("**/api/admin/people", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ready: true, people } });
    const body = route.request().postDataJSON() as { action: string; id?: string; name?: string; email?: string };
    sent.push(body);
    if (body.action === "remove") return route.fulfill({ json: { ready: true, people: (people = []) } });
    if (body.action === "add") people = [person({ state: "invited", lastSignInAt: null, linkExpiresAt: "2026-12-25T15:00:00.000Z" })];
    return route.fulfill({ json: { ready: true, people, link: { id: people[0].id, url, emailed: body.action === "add" } } });
  });
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "People who can sign in" })).toBeVisible();
  await expect(page.getByText("They see Families only: Requests, Leads, Galleries (the families they edit) and Shoots", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Add and email their link" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Their name and email, please." })).toBeVisible();
  await page.getByLabel("Their name").fill("Sam Editor");
  await page.getByLabel("Their email").fill("sam@example.com");
  await page.getByRole("button", { name: "Add and email their link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sam Editor is added. Their link is in their email (sam@example.com)." })).toBeVisible();
  const list = page.getByRole("list", { name: "People who can sign in" });
  await expect(list).toContainText("Sam Editor");
  await expect(list).toContainText("sam@example.com · Hasn't chosen a password yet · link works until Dec 25");
  await expect(page.getByLabel("Their name")).toHaveValue("");
  // text it from the phone, or copy it
  await expect(page.getByRole("link", { name: "Text it" })).toHaveAttribute("href", `sms:?&body=${encodeURIComponent(`Hi Sam! Here's your link to the Tiny Humans owner area. Choose your password, then sign in with your email: ${url}`)}`);
  await page.getByRole("button", { name: "Copy Sam's link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied. It works once, for 7 days." })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  // the email didn't go out: say so, the link is still there to copy
  await page.getByRole("button", { name: "Send a new link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "New link made, but the email didn't go out. Copy it or text it." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy Sam's link" })).toBeVisible();
  // Remove asks first
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Remove" }).click();
  expect(sent).toHaveLength(2);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sam Editor is removed." })).toBeVisible();
  await expect(page.getByRole("list", { name: "People who can sign in" })).toHaveCount(0);
  expect(sent).toEqual([
    { action: "add", name: "Sam Editor", email: "sam@example.com" },
    { action: "link", id: person().id },
    { action: "remove", id: person().id },
  ]);
});

test("someone the owner added: Families only, with their name in the menu; any other page opens Leads", async ({ page }, testInfo) => {
  ownerOnly(testInfo);
  await settings(page);
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { authenticated: true, person: { name: "Sam Editor", email: "sam@example.com" }, authConfigured: true, storageConfigured: true } }));
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { leads: [], counts: { all: 0, pending: 0, confirmed: 0, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 0, money: { unpaidCount: 0 } } }));
  const todos: string[] = [];
  await page.route("**/api/admin/todos", (route) => (todos.push(route.request().url()), route.fulfill({ status: 403, json: { error: "This part is for the owner." } })));
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Owner area" });
  await expect(menu.getByText("Signed in as Sam Editor")).toBeVisible();
  await expect(menu.getByRole("link")).toHaveText(["Families", "Requests", "Leads", "Galleries", "Shoots"]);
  await expect(page.getByRole("link", { name: /Dashboard|Booking|Website|To do/ })).toHaveCount(0);
  expect(todos).toEqual([]);
});

test("the server keeps someone the owner added to Families, whatever they type", async ({ request }, testInfo) => {
  ownerOnly(testInfo);
  const secret = process.env.ADMIN_SESSION_SECRET ?? "playwright-local-session-secret-not-for-production";
  const cookie = `th_admin=${createSessionToken(secret, 0, 3600, Date.now(), "0b9f6c1e-7a2d-4c3b-9e8f-112233445566")}`;
  // prices, the dashboard, People: refused before anything runs
  for (const path of ["/api/admin/pricing", "/api/admin/dashboard", "/api/admin/people", "/api/admin/todos"]) {
    const res = await request.get(path, { headers: { cookie } });
    expect(res.status(), path).toBe(403);
    expect(await res.json()).toEqual({ error: "This part is for the owner." });
  }
  // Leads gets through to the usual check (this test build has no database, so nobody is on the list: sign in first)
  expect((await request.get("/api/admin/leads", { headers: { cookie } })).status()).toBe(401);
});

test("their link: choose a password (twice, 10+ characters), then the owner area opens", async ({ page }, testInfo) => {
  ownerOnly(testInfo);
  const token = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
  const sent: unknown[] = [];
  let expired = true;
  await page.route("**/api/admin/people/join", (route) => {
    sent.push(route.request().postDataJSON());
    return expired ? route.fulfill({ status: 410, json: { error: "This link expired or was already used. Ask Adrian for a new one." } }) : route.fulfill({ json: { ok: true } });
  });
  await signedInAdmin(page);
  await page.route("**/api/admin/leads?*", (route) => route.fulfill({ json: { leads: [], counts: { all: 0, pending: 0, confirmed: 0, rescheduled: 0, cancelled: 0, completed: 0, past: 0, not_paid: 0 }, total: 0, money: { unpaidCount: 0 } } }));
  await page.goto(`/admin/join/${token}`);
  await expect(page.getByRole("heading", { name: "Choose your password" })).toBeVisible();
  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Save and open the owner area" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "At least 10 characters." })).toBeVisible();
  await page.getByLabel("New password").fill("sam-edits-2026");
  await page.getByLabel("Type it again").fill("sam-edits-2025");
  await page.getByRole("button", { name: "Save and open the owner area" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The two passwords aren't the same." })).toBeVisible();
  await page.getByLabel("Type it again").fill("sam-edits-2026");
  await page.getByRole("button", { name: "Save and open the owner area" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This link expired or was already used. Ask Adrian for a new one." })).toBeVisible();
  expired = false;
  await page.getByRole("button", { name: "Save and open the owner area" }).click();
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  expect(sent).toEqual([
    { token, password: "sam-edits-2026" },
    { token, password: "sam-edits-2026" },
  ]);
});
