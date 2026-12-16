import { expect, test } from "@playwright/test";
import type { TodoItem, TodoList } from "@/lib/todo/types";
import { signedInAdmin } from "./fixtures/admin";

/**
 * To do (owner, Dec 16, Layout A): the coming shoots on top, then what to do by date (Late, then each day). The delivery to-do appears
 * when the picks come in (due the 5th day), with "Add to calendar"; a tick moves one to the Done tab, which puts it back.
 * Emails that didn't arrive are one message, a line per family with how many, never to-dos.
 */
const deliver: TodoItem = {
  key: "deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z",
  kind: "deliver",
  due: "2026-12-14",
  title: "Deliver Camila Torres’s 25 photos",
  sub: "Picks in Dec 9 · deliver by Dec 14",
  tag: "1 day late",
  urgent: true,
  href: "/admin/leads?lead=TH-20261203-0001&tab=all&open=gallery",
  go: "Open 3 · Deliver",
  calendarHref: "/api/admin/todos/calendar?reference=TH-20261203-0001",
};
const request: TodoItem = {
  key: "request:5b0b5b0b-0000-4000-8000-000000000001",
  kind: "request",
  due: "2026-12-15",
  title: "Answer Maria’s request",
  sub: "Fri, Jan 8 · 9:00 am · Tiny Life at Home",
  tag: "Held 22 h more",
  urgent: false,
  href: "/admin/requests",
  go: "Open the request",
  calendarHref: null,
};
const list = (over: Partial<TodoList> = {}): TodoList => ({
  today: "2026-12-15",
  upcoming: [
    { reference: "TH-20261216-0002", date: "2026-12-16", start: "10:00", end: "12:00", parentName: "Daniela Ruiz", bundleName: "Tiny Life at Home", location: "1500 Bay Rd, Miami Beach, FL 33139", status: "confirmed", phone: "(305) 555-0142", email: "daniela@example.com", waiver: null },
  ],
  items: [deliver, request],
  done: [],
  emailIssues: [],
  newRequests: 1,
  ...over,
});

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "iphone-safari", "Chrome on a phone and a computer covers the owner area");
  await signedInAdmin(page);
});

test("To do: the coming shoots first, then Late and Today, with Add to calendar on the delivery", async ({ page }) => {
  await page.route("**/api/admin/todos", (route) => route.fulfill({ json: list() }));
  await page.goto("/admin/todo");
  await expect(page.getByRole("heading", { name: "To do", level: 1 })).toBeVisible();
  await expect(page.getByText("2 to do · 1 late")).toBeVisible();

  const comingUp = page.getByRole("region", { name: "Coming up" });
  await expect(comingUp.getByRole("heading", { name: "Tomorrow" })).toBeVisible();
  await expect(comingUp.getByRole("link", { name: "Daniela Ruiz: details in Leads" })).toBeVisible();

  await expect(page.getByRole("heading", { name: /^Late/, level: 3 })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Today/, level: 3 })).toBeVisible();
  await expect(page.getByText("Picks in Dec 9 · deliver by Dec 14")).toBeVisible();
  await expect(page.getByText("1 day late")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open 3 · Deliver" })).toHaveAttribute("href", deliver.href!);
  await expect(page.getByRole("link", { name: "Add to calendar: Deliver Camila Torres’s 25 photos" })).toHaveAttribute("href", deliver.calendarHref!);
  // only the delivery has a calendar button
  await expect(page.getByRole("link", { name: /^Add to calendar/ })).toHaveCount(1);

  // no email problems, no message
  await expect(page.getByRole("region", { name: "Emails that didn't arrive" })).toHaveCount(0);

  // the menu's badges: 2 to-dos, 1 new request
  const menu = page.getByRole("navigation", { name: "Owner area" });
  await expect(menu.getByRole("link", { name: "To do 2 to-dos" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Families 1 new request" })).toBeVisible();
});

test("To do: the tick hides one, Put back brings it back, and your own to-do is added", async ({ page }) => {
  const posted: unknown[] = [];
  let state = list();
  await page.route("**/api/admin/todos", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: state });
    const body = route.request().postDataJSON() as { action: string; done?: boolean; title?: string };
    posted.push(body);
    if (body.action === "done" && body.done) state = list({ items: [request], done: [{ key: deliver.key, title: deliver.title, day: "2026-12-15" }, { key: "own:old", title: "Order thank-you cards", day: "2026-12-13" }] });
    else if (body.action === "done") state = list();
    else if (body.action === "add") {
      state = list({ items: [deliver, request, { ...request, key: "own:6c6c6c6c-0000-4000-8000-000000000001", kind: "own", due: "2026-12-18", title: body.title!, sub: "Added by you · 3:30 pm", tag: "Fri, Dec 18", href: null, go: null, inCalendar: true }] });
      return route.fulfill({ json: { ...state, calendar: "added" } });
    }
    return route.fulfill({ json: state });
  });
  await page.goto("/admin/todo");

  // Done is its own tab at the top (owner, Dec 16): nothing done shows under the list
  const tabs = page.getByRole("group", { name: "Show to-dos or done" });
  await expect(tabs.getByRole("button", { name: "To do 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.getByRole("button", { name: "Done 0" })).toBeVisible();

  // ticked while it saves, then it leaves the list for the Done tab
  await page.getByRole("checkbox", { name: "Mark done: Deliver Camila Torres’s 25 photos" }).click();
  await expect(page.getByRole("checkbox", { name: "Mark done: Deliver Camila Torres’s 25 photos" })).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Done. It's in the Done tab now.");
  await expect(page.getByRole("button", { name: /^Put back/ })).toHaveCount(0);
  await tabs.getByRole("button", { name: "Done 2" }).click();
  await expect(tabs.getByRole("button", { name: "Done 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Today 1", level: 3 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sun, Dec 13 1", level: 3 })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Coming up" })).toHaveCount(0);
  await page.getByRole("button", { name: "Put back: Deliver Camila Torres’s 25 photos" }).click();
  await tabs.getByRole("button", { name: "To do 2" }).click();
  await expect(page.getByRole("checkbox", { name: "Mark done: Deliver Camila Torres’s 25 photos" })).toBeVisible();

  // "+" (owner, Dec 16: a floating button on phones, at the top on a computer) opens Add a to-do; one with a day goes
  // in the calendar too, like a confirmed session
  await expect(page.getByLabel("What to do")).toHaveCount(0);
  await page.getByRole("button", { name: "Add a to-do" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a to-do" });
  await sheet.getByLabel("What to do").fill("Buy more newborn wraps");
  await expect(sheet.getByText("Pick a day and it also goes in your calendar, like your sessions, so your phone reminds you.")).toBeVisible();
  await expect(sheet.getByLabel("Time (optional)")).toBeDisabled();
  await sheet.getByLabel("Day (optional)").fill("2026-12-18");
  await expect(sheet.getByText(/your phone reminds you at 9:00 am\. It never blocks a booking time\./)).toBeVisible();
  await sheet.getByLabel("Time (optional)").fill("15:30");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Added, and it's in your calendar.");
  const mine = page.getByRole("listitem").filter({ hasText: "Buy more newborn wraps" });
  await expect(mine.getByText("Added by you · 3:30 pm")).toBeVisible();
  await expect(mine.getByText("✓ In your calendar")).toBeVisible();
  await expect(mine.getByRole("button", { name: "Delete: Buy more newborn wraps" })).toBeVisible();

  // Cancel closes it without adding
  await page.getByRole("button", { name: "Add a to-do" }).click();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toBeHidden();

  expect(posted).toEqual([
    { action: "done", key: deliver.key, title: deliver.title, done: true },
    { action: "done", key: deliver.key, title: deliver.title, done: false },
    { action: "add", title: "Buy more newborn wraps", dueOn: "2026-12-18", dueTime: "15:30" },
  ]);
});

test("by date, no This week; Look by date opens a calendar with a dot on each day that has to-dos (owner, Dec 16)", async ({ page }) => {
  const own = (key: string, title: string, due: string | null) => ({ ...request, key, kind: "own" as const, due, title, sub: "Added by you", tag: "", href: null, go: null });
  await page.route("**/api/admin/todos", (route) =>
    route.fulfill({ json: list({ upcoming: [], items: [deliver, request, own("own:1", "Pick up the new backdrop", "2026-12-21"), own("own:2", "Order thank-you cards", "2027-01-04"), own("own:3", "Clean the props", null)] }) }),
  );
  await page.goto("/admin/todo");
  const titles = page.getByRole("heading", { level: 3 });
  await expect(titles).toHaveText(["Late 1", "Today 1", "Mon, Dec 21 1", "Mon, Jan 4 1", "No date 1"]);
  await expect(page.getByText("This week")).toHaveCount(0);

  // the calendar shows only when asked
  const dates = page.getByRole("group", { name: "Look by date" });
  await expect(dates).toHaveCount(0);
  await page.getByRole("button", { name: "Look by date" }).click();
  await expect(dates.getByText("December 2026")).toBeVisible();
  await expect(dates.getByRole("button", { name: "Mon, Dec 21: 1 to-do" })).toBeEnabled();
  await expect(dates.getByRole("button", { name: "Mon, Dec 14: 1 to-do, late" })).toBeEnabled();
  await expect(dates.getByRole("button", { name: "Tue, Dec 22: nothing to do" })).toBeDisabled();
  await dates.getByRole("button", { name: "Next month: January 2027" }).click();
  await expect(dates.getByText("January 2027")).toBeVisible();
  await dates.getByRole("button", { name: "Previous month: December 2026" }).click();

  // a day shows only its to-dos; Show all dates brings the rest back
  await dates.getByRole("button", { name: "Mon, Dec 21: 1 to-do" }).click();
  await expect(dates).toHaveCount(0);
  await expect(page.getByText("Showing Mon, Dec 21.")).toBeVisible();
  await expect(titles).toHaveText(["Mon, Dec 21 1"]);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.getByRole("button", { name: "Show all dates" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(5);

  // a late day says so
  await page.getByRole("button", { name: "Look by date" }).click();
  await dates.getByRole("button", { name: "Mon, Dec 14: 1 to-do, late" }).click();
  await expect(titles).toHaveText(["Yesterday · late 1"]);
});

test("emails that didn't arrive: after Coming up, one line; tap for who and which, Delete hides a family (owner, Dec 16)", async ({ page }) => {
  const sofia = { key: "email:TH-20261201-0005", who: "Sofia Martinez", count: 3, emails: ["Confirmation email", "3-day reminder"], href: "/admin/leads?lead=TH-20261201-0005&tab=all" };
  const who = { key: "email:who@example.com", who: "who@example.com", count: 1, emails: ["Gallery email"], href: null };
  const sent: unknown[] = [];
  let issues = [sofia, who];
  await page.route("**/api/admin/todos", (route) => {
    if (route.request().method() === "POST") {
      sent.push(route.request().postDataJSON());
      issues = [who];
    }
    return route.fulfill({ json: list({ emailIssues: issues }) });
  });
  await page.goto("/admin/todo");
  const mail = page.getByRole("region", { name: "Emails that didn't arrive" });
  const toggle = mail.getByRole("button", { name: "✉ 4 emails didn't arrive" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(mail.getByRole("listitem")).toHaveCount(0);

  // the order: Coming up, then this, then the list
  const top = async (l: ReturnType<typeof page.getByRole>) => (await l.boundingBox())!.y;
  expect(await top(page.getByRole("heading", { name: "Coming up" }))).toBeLessThan(await top(toggle));
  expect(await top(toggle)).toBeLessThan(await top(page.getByRole("heading", { name: "To do", level: 2 })));

  await toggle.click();
  await expect(mail.getByRole("listitem")).toHaveText(["Sofia Martinez · 3 emailsConfirmation email, 3-day reminderDelete", "who@example.com · 1 emailGallery emailDelete"]);
  await expect(mail.getByRole("link", { name: "Sofia Martinez" })).toHaveAttribute("href", "/admin/leads?lead=TH-20261201-0005&tab=all");
  await expect(mail.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByText("2 to do · 1 late")).toBeVisible();

  await mail.getByRole("button", { name: "Delete Sofia Martinez" }).click();
  await expect(mail.getByRole("listitem")).toHaveCount(1);
  await expect(mail.getByRole("button", { name: "✉ An email didn't arrive" })).toBeVisible();
  expect(sent).toEqual([{ action: "done", key: "email:TH-20261201-0005", title: "Sofia Martinez: emails didn't arrive", done: true }]);
});

test("To do without the database says so", async ({ page }) => {
  await page.route("**/api/admin/todos", (route) => route.fulfill({ status: 503, json: { error: "The database isn't connected yet, so there's no To do list." } }));
  await page.goto("/admin/todo");
  await expect(page.getByText("Your To do list appears once the database is connected.")).toBeVisible();
});
