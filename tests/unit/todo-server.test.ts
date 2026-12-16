import { drizzle } from "drizzle-orm/pg-proxy";
import { beforeEach, expect, test, vi } from "vitest";

/**
 * To do (owner, Dec 16): the real queries run against a fake Postgres. Picks that came in make a delivery to-do with
 * its 3-to-5-day window and an Add to calendar link; the calendar event lands on the last day, at the hour they came
 * in, with a reminder the day before. A hand tick hides it and lists it under Done today.
 */
const h = vi.hoisted(() => ({ asked: [] as string[], ticks: [] as unknown[][], own: [] as unknown[][] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql) => {
    h.asked.push(sql);
    // Wed Dec 9, 10:00 am in Miami: Camila Torres sent 25 picks
    if (/from "galleries" inner join "bookings"/.test(sql)) return { rows: [["TH-20261203-0001", "Camila Torres", "Our Little Story", "2026-12-09 15:00:00+00", 25]] };
    if (/from "todo_ticks"/.test(sql)) return { rows: h.ticks };
    if (/from "owner_todos"/.test(sql)) return { rows: h.own };
    if (/^select count\(\*\) from "booking_requests"/.test(sql)) return { rows: [[2]] };
    return { rows: [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { deliveryEvent, getTodos } from "@/lib/todo/server";

beforeEach(() => {
  h.asked = [];
  h.ticks = [];
  h.own = [];
});

test("picks in Dec 9: deliver Dec 12 to Dec 14; on Dec 15 it's a day late, with Add to calendar", async () => {
  const list = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(list.today).toBe("2026-12-15");
  expect(list.newRequests).toBe(2);
  expect(list.items).toEqual([
    {
      key: "deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z",
      kind: "deliver",
      when: "late",
      title: "Deliver Camila Torres’s 25 photos",
      sub: "Picks in Dec 9 · deliver Dec 12 to Dec 14",
      tag: "1 day late",
      urgent: true,
      href: "/admin/leads?lead=TH-20261203-0001&tab=all&open=gallery",
      go: "Open 3 · Deliver",
      calendarHref: "/api/admin/todos/calendar?reference=TH-20261203-0001",
    },
  ]);
  // only galleries waiting for delivery (editing, picks sent), never a cancelled booking
  const picks = h.asked.find((q) => q.includes('from "galleries" inner join "bookings"'))!;
  expect(picks).toMatch(/"galleries"\."stage" = \$\d+/);
  expect(picks).toMatch(/"galleries"\."picks_sent_at" is not null/);
  expect(picks).toMatch(/"bookings"\."status" <> \$\d+/);
});

test("the day the picks come in, it's in This week; a hand tick hides it and lists it under Done today", async () => {
  expect((await getTodos(new Date("2026-12-09T20:00:00Z"))).items[0]).toMatchObject({ when: "week", tag: "In 3 to 5 days" });
  h.ticks = [["deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z", "Deliver Camila Torres’s 25 photos", "2026-12-15 16:00:00+00"]];
  h.own = [["6c6c6c6c-0000-4000-8000-000000000001", "Buy more newborn wraps", "2026-12-14", null, "2026-12-10 12:00:00+00"]];
  const list = await getTodos(new Date("2026-12-15T17:00:00Z"));
  expect(list.items).toEqual([expect.objectContaining({ key: "own:6c6c6c6c-0000-4000-8000-000000000001", kind: "own", when: "mine", title: "Buy more newborn wraps", tag: "Was due Dec 14", urgent: true })]);
  expect(list.doneToday).toEqual([{ key: "deliver:TH-20261203-0001:2026-12-09T15:00:00.000Z", title: "Deliver Camila Torres’s 25 photos" }]);
});

test("Add to calendar: Mon, Dec 14 at 10:00 am Miami (the hour the picks came in), 30 minutes, reminder a day before", async () => {
  const event = await deliveryEvent("TH-20261203-0001", new Date("2026-12-10T12:00:00Z"));
  expect(event?.name).toBe("deliver-TH-20261203-0001.ics");
  const file = event!.file.replace(/\r\n /g, "");
  expect(file).toContain("DTSTART:20261214T150000Z");
  expect(file).toContain("DTEND:20261214T153000Z");
  expect(file).toContain("TRIGGER:-PT1440M");
  expect(file).toContain("SUMMARY:Tiny Humans · Deliver Camila Torres’s 25 photos");
  expect(file).toContain("DESCRIPTION:Picks came in Wed\\, Dec 9: deliver between Sat\\, Dec 12 and Mon\\, Dec 14.\\nCamila Torres · Our Little Story · 25 photos · TH-20261203-0001\\n");
});
