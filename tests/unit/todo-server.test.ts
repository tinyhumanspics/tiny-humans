import { drizzle } from "drizzle-orm/pg-proxy";
import { beforeEach, expect, test, vi } from "vitest";

/**
 * To do (owner, Dec 16): the real queries run against a fake Postgres. Picks that came in make a delivery to-do with
 * its 3-to-5-day window and an Add to calendar link; the calendar event lands on the last day, at the hour they came
 * in, with a reminder the day before. A hand tick moves it to the Done tab (the last 7 days). Emails that didn't arrive
 * are one line per family with how many, never to-dos.
 */
const h = vi.hoisted(() => ({ asked: [] as string[], ticks: [] as unknown[][], own: [] as unknown[][], problems: [] as unknown[], cleanups: [] as unknown[][], bw: 0, orders: [] as unknown[][] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql) => {
    h.asked.push(sql);
    if (/"cleaned_up_at" is null/.test(sql)) return { rows: h.cleanups };
    // Wed Dec 9, 10:00 am in Miami: Camila Torres sent 25 picks
    if (/from "galleries" inner join "bookings"/.test(sql)) return { rows: [["b1", "TH-20261203-0001", "Camila Torres", "Our Little Story", "2026-12-09 15:00:00+00", 25, h.bw]] };
    if (/^select "lines", "buyer" from "photo_extra_orders"/.test(sql)) return { rows: h.orders };
    if (/from "todo_ticks"/.test(sql)) return { rows: h.ticks };
    if (/from "owner_todos"/.test(sql)) return { rows: h.own };
    if (/^select count\(\*\) from "booking_requests"/.test(sql)) return { rows: [[2]] };
    return { rows: [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

vi.mock("@/lib/admin/dashboard", async (original) => ({ ...(await original<object>()), emailProblemsIn: async () => h.problems }));

import { deliveryEvent, getTodos } from "@/lib/todo/server";

const problem = (name: string | null, reference: string | null, email: string, at: string, emailName = "3-day reminder") => ({ at, kind: "bounced", email, name, emailName, reference, detail: null });

beforeEach(() => {
  h.asked = [];
  h.ticks = [];
  h.own = [];
  h.problems = [];
  h.cleanups = [];
  h.bw = 0;
  h.orders = [];
});

test("picks in Dec 9: deliver by Dec 14; on Dec 15 it's a day late, with Add to calendar", async () => {
  const list = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(list.today).toBe("2026-12-15");
  expect(list.newRequests).toBe(2);
  expect(list.items).toEqual([
    {
      key: "deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z",
      kind: "deliver",
      due: "2026-12-14",
      title: "Deliver Camila Torres’s 25 photos",
      sub: "Picks in Dec 9 · deliver by Dec 14",
      tag: "1 day late",
      urgent: true,
      href: "/admin/galleries/TH-20261203-0001",
      go: "Open their gallery",
      calendarHref: "/api/admin/todos/calendar?reference=TH-20261203-0001",
    },
  ]);
  // only galleries waiting for delivery (editing, picks sent), never a cancelled booking
  const picks = h.asked.find((q) => q.includes('from "galleries" inner join "bookings"') && q.includes("picks_sent_at"))!;
  expect(picks).toMatch(/"galleries"\."stage" = \$\d+/);
  expect(picks).toMatch(/"galleries"\."picks_sent_at" is not null/);
  expect(picks).toMatch(/"bookings"\."status" <> \$\d+/);
});

test("the day the picks come in, it's in This week; a hand tick moves it to Done, which keeps the last 7 days", async () => {
  expect((await getTodos(new Date("2026-12-09T20:00:00Z"))).items[0]).toMatchObject({ due: "2026-12-14", tag: "Due in 5 days" });
  h.ticks = [
    ["deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z", "Deliver Camila Torres’s 25 photos", "2026-12-15 16:00:00+00"],
    ["request:R-1", "Answer Maria’s request", "2026-12-09 16:00:00+00"],
    ["request:R-0", "Answer Paola’s request", "2026-12-09 04:00:00+00"],
  ];
  h.own = [["6c6c6c6c-0000-4000-8000-000000000001", "Buy more newborn wraps", "2026-12-14", null, "2026-12-10 12:00:00+00"]];
  const list = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(list.items).toEqual([expect.objectContaining({ key: "own:6c6c6c6c-0000-4000-8000-000000000001", kind: "own", due: "2026-12-14", title: "Buy more newborn wraps", tag: "Was due Dec 14", urgent: true })]);
  // Dec 9 at 11:00 pm Miami is still 7 days back (Dec 9 to Dec 15); Dec 8 at 11:00 pm is not
  expect(list.done).toEqual([
    { key: "deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z", title: "Deliver Camila Torres’s 25 photos", day: "2026-12-15" },
    { key: "request:R-1", title: "Answer Maria’s request", day: "2026-12-09" },
  ]);
});

test("a closed gallery whose folder isn't cleaned up: Clean up their folder, today until it's done (owner, Dec 19)", async () => {
  h.cleanups = [
    ["TH-20260801-0002", "Gabriela Ruiz", "2026-11-30 18:00:00+00"],
    ["TH-20260901-0003", "Ana Diaz", null],
  ];
  const list = await getTodos(new Date("2026-12-19T17:00:00Z"));
  const cleanups = list.items.filter((t) => t.kind === "cleanup");
  expect(cleanups).toEqual([
    {
      key: "cleanup:TH-20260801-0002",
      kind: "cleanup",
      due: "2026-12-19",
      title: "Clean up Gabriela Ruiz’s folder",
      sub: "Gallery closed Nov 30 · keeps Finished pictures",
      tag: "Gallery closed",
      urgent: false,
      href: "/admin/galleries/TH-20260801-0002",
      go: "Open their gallery",
      calendarHref: null,
    },
    expect.objectContaining({ key: "cleanup:TH-20260901-0003", due: "2026-12-19", sub: "Gallery closed · keeps Finished pictures" }),
  ]);
  // delivered and closed (marked, or day 30 passed), with a folder, not cleaned up, never a cancelled booking
  const q = h.asked.find((x) => x.includes('"cleaned_up_at" is null'))!;
  expect(q).toMatch(/"galleries"\."delivered_at" is not null/);
  expect(q).toMatch(/"galleries"\."client_folder_id" is not null/);
  expect(q).toMatch(/"galleries"\."closes_at" <= \$\d+/);
  expect(q).toMatch(/"bookings"\."status" <> \$\d+/);
  // a hand tick hides it, like the others
  h.ticks = [["cleanup:TH-20260801-0002", "Clean up Gabriela Ruiz’s folder", "2026-12-19 16:00:00+00"]];
  expect((await getTodos(new Date("2026-12-19T17:00:00Z"))).items.map((t) => t.key)).not.toContain("cleanup:TH-20260801-0002");
});

test("emails that didn't arrive: one line per family with how many, and no to-do for them", async () => {
  h.problems = [
    problem("Sofia Martinez", "TH-20261201-0005", "sofia@gmial.com", "2026-12-15T12:00:00.000Z"),
    problem("Ana Rivera", "TH-20261202-0006", "ana@example.com", "2026-12-14T12:00:00.000Z"),
    problem("Sofia Martinez", "TH-20261201-0005", "sofia@gmial.com", "2026-12-13T12:00:00.000Z", "confirmation email"),
    problem("Sofia Martinez", "TH-20261201-0005", "sofia@gmial.com", "2026-12-12T12:00:00.000Z"),
    problem(null, null, "who@example.com", "2026-12-12T12:00:00.000Z"),
  ];
  const list = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(list.emailIssues).toEqual([
    { key: "email:TH-20261201-0005", who: "Sofia Martinez", count: 3, emails: ["3-day reminder", "Confirmation email"], href: "/admin/leads?lead=TH-20261201-0005&tab=all" },
    { key: "email:TH-20261202-0006", who: "Ana Rivera", count: 1, emails: ["3-day reminder"], href: "/admin/leads?lead=TH-20261202-0006&tab=all" },
    { key: "email:who@example.com", who: "who@example.com", count: 1, emails: ["3-day reminder"], href: null },
  ]);
  expect(list.items.map((t) => t.kind)).toEqual(["deliver"]);
});

test("Delete on a family's emails hides them, not in Done; a new one after that shows again (owner, Dec 16)", async () => {
  h.problems = [
    problem("Sofia Martinez", "TH-20261201-0005", "sofia@gmial.com", "2026-12-14T12:00:00.000Z"),
    problem("Ana Rivera", "TH-20261202-0006", "ana@example.com", "2026-12-14T12:00:00.000Z"),
  ];
  h.ticks = [["email:TH-20261201-0005", "Sofia Martinez: emails didn't arrive", "2026-12-15 13:00:00+00"]];
  const list = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(list.emailIssues.map((i) => i.who)).toEqual(["Ana Rivera"]);
  expect(list.done).toEqual([]);

  h.problems.unshift(problem("Sofia Martinez", "TH-20261201-0005", "sofia@gmial.com", "2026-12-15T16:00:00.000Z", "gallery email"));
  const later = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(later.emailIssues[0]).toMatchObject({ who: "Sofia Martinez", count: 1, emails: ["Gallery email"] });
});

test("Add to calendar: Mon, Dec 14 at 10:00 am Miami (the hour the picks came in), 30 minutes, reminder a day before", async () => {
  const event = await deliveryEvent("TH-20261203-0001", new Date("2026-12-10T12:00:00Z"));
  expect(event?.name).toBe("deliver-TH-20261203-0001.ics");
  const file = event!.file.replace(/\r\n /g, "");
  expect(file).toContain("DTSTART:20261214T150000Z");
  expect(file).toContain("DTEND:20261214T153000Z");
  expect(file).toContain("TRIGGER:-PT1440M");
  expect(file).toContain("SUMMARY:Tiny Humans · Deliver Camila Torres’s 25 photos");
  expect(file).toContain("DESCRIPTION:Picks came in Wed\\, Dec 9: deliver by Mon\\, Dec 14.\\nCamila Torres · Our Little Story · TH-20261203-0001\\nPhotos to deliver: 25\\nExtra photos bought: none\\n");
});

test("a black and white pick is named, so it doesn't look like a paid extra (owner, Dec 29): 25 photos + 1 black and white", async () => {
  h.bw = 1;
  const list = await getTodos(new Date("2026-12-12T17:00:00Z"));
  expect(list.items[0].title).toBe("Deliver Camila Torres’s 25 photos + 1 black and white");
  const file = (await deliveryEvent("TH-20261203-0001", new Date("2026-12-10T12:00:00Z")))!.file.replace(/\r\n /g, "");
  expect(file).toContain("SUMMARY:Tiny Humans · Deliver Camila Torres’s 25 photos + 1 black and white");
  expect(file).toContain("Photos to deliver: 26 (25 picks + 1 in black and white)\\nExtra photos bought: none");
});

test("extra photos they paid for are said on their own line, and are already in the count", async () => {
  h.orders = [[JSON.stringify([{ kind: "extra_photos", quantity: 5, unitCents: 1500, totalCents: 7500, delivery: { kind: "with_gallery" } }]), "first"]];
  const file = (await deliveryEvent("TH-20261203-0001", new Date("2026-12-10T12:00:00Z")))!.file.replace(/\r\n /g, "");
  expect(file).toContain("SUMMARY:Tiny Humans · Deliver Camila Torres’s 25 photos\r\n");
  expect(file).toContain("Photos to deliver: 25\\nExtra photos bought: 5 (already counted)");
});
