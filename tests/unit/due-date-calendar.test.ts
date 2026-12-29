import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/**
 * Every reserved due date is on the owner's Outlook calendar (owner, Dec 29). The real code runs against a fake Postgres
 * and a fake Outlook: the whole day, marked free (it never takes a booking time), in the sessions' color, once each; it
 * comes off when it isn't happening.
 */
const h = vi.hoisted(() => ({
  rows: [] as unknown[][],
  updates: [] as unknown[][],
  outlook: [] as { path: string; method: string; body: Record<string, unknown> | null }[],
  outlookDown: false,
  saveFails: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/monitoring/report", () => ({ reportFailure: vi.fn(async () => undefined) }));
vi.mock("@/lib/microsoft/graph", () => ({
  GraphError: class GraphError extends Error {
    status = 500;
  },
  graphFetch: vi.fn(async (path: string, init: { method: string; body?: string }) => {
    h.outlook.push({ path, method: init.method, body: init.body ? JSON.parse(init.body) : null });
    if (h.outlookDown) throw new Error("Outlook is down");
    return init.method === "POST" ? { id: `EVENT-${h.outlook.length}` } : undefined;
  }),
}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql, params) => {
    if (/^update "due_date_reservations"/.test(sql)) {
      if (h.saveFails) throw new Error("no database");
      h.updates.push(params);
      return { rows: [] };
    }
    return { rows: /^select .* from "due_date_reservations"/.test(sql) ? h.rows : [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { dueDateReservations } from "@/lib/db/schema";
import { syncDueCalendar } from "@/lib/due-date/calendar";

const NOW = new Date("2026-12-29T15:00:00Z"); // Tue, Dec 29, 10:00 am Miami
const ID = "6c6c6c6c-0000-4000-8000-000000000001";

/** A reservation as Postgres answers it, with its session's status and day (null = no session yet). */
function reservation(over: Partial<Record<keyof typeof dueDateReservations.$inferSelect, unknown>> = {}, session: [string, string] | [null, null] = [null, null]): unknown[] {
  const at = "2026-12-28 15:00:00+00";
  const row: Record<string, unknown> = {
    id: ID, reference: "TH-D-ABCD", packageId: "our-little-story", packageName: "Our Little Story", regularPriceCents: 34900, bundlePriceCents: 34900,
    babyCount: 1, dueDate: "2027-02-10", parentName: "Ana <Test>", email: "ana@example.com", phone: "305-555-0100", locale: "en", street: "", city: "", zip: "33139",
    status: "reserved", depositCents: 5000, depositStatus: "paid", scheduleTokenHash: "x", createdAt: at, updatedAt: at, ...over,
  };
  return [...Object.keys(getTableColumns(dueDateReservations)).map((k) => row[k] ?? null), ...session];
}
const posted = () => h.outlook.filter((c) => c.method === "POST").map((c) => c.body!);
const deleted = () => h.outlook.filter((c) => c.method === "DELETE").map((c) => c.path);

beforeEach(() => {
  h.rows = [];
  h.updates = [];
  h.outlook = [];
  h.outlookDown = false;
  h.saveFails = false;
  vi.stubEnv("BOOKING_PROVIDER", "outlook");
  vi.stubEnv("MICROSOFT_TENANT_ID", "t");
  vi.stubEnv("MICROSOFT_CLIENT_ID", "c");
  vi.stubEnv("MICROSOFT_CLIENT_SECRET", "s");
});
afterEach(() => vi.unstubAllEnvs());

test("a reserved due date: the whole day, free, the sessions' color, alert a week before at 9:00 am, its event kept", async () => {
  h.rows = [reservation()];
  expect(await syncDueCalendar(NOW)).toBe(1);
  expect(posted()).toEqual([
    expect.objectContaining({
      subject: "Due date - Ana <Test> - Our Little Story",
      isAllDay: true,
      start: { dateTime: "2027-02-10T00:00:00", timeZone: "Eastern Standard Time" },
      end: { dateTime: "2027-02-11T00:00:00", timeZone: "Eastern Standard Time" },
      showAs: "free",
      categories: ["Tiny Humans"],
      isReminderOn: true,
      reminderMinutesBeforeStart: 7 * 1440 - 9 * 60,
    }),
  ]);
  const details = (posted()[0].body as { content: string }).content;
  expect(details).toContain("305-555-0100");
  expect(details).toContain("Ana &lt;Test&gt;");
  expect(h.updates).toEqual([["EVENT-1", ID]]);
});

test("a due date a week away or less: the alert is the day before at 9:00 am", async () => {
  h.rows = [reservation({ dueDate: "2027-01-05" })];
  await syncDueCalendar(NOW);
  expect(posted()[0].reminderMinutesBeforeStart).toBe(1440 - 9 * 60);
});

test("already on the calendar: not added again; a session booked to hold their day keeps it", async () => {
  h.rows = [reservation({ calendarEventId: "E1" }), reservation({ calendarEventId: "E2", status: "scheduled" }, ["confirmed", "2027-02-20"])];
  expect(await syncDueCalendar(NOW)).toBe(0);
  expect(h.outlook).toEqual([]);
  // booked before the due dates went on the calendar: it's added too
  h.rows = [reservation({ status: "scheduled" }, ["confirmed", "2027-02-20"])];
  expect(await syncDueCalendar(NOW)).toBe(1);
});

test("it comes off when it isn't happening: cancelled, its session cancelled or deleted, or the baby came early", async () => {
  h.rows = [
    reservation({ calendarEventId: "E1", status: "cancelled" }),
    reservation({ calendarEventId: "E2", status: "scheduled" }, ["cancelled", "2027-02-20"]),
    reservation({ calendarEventId: "E3", status: "scheduled" }),
    reservation({ calendarEventId: "E4", status: "scheduled" }, ["confirmed", "2027-02-06"]),
  ];
  expect(await syncDueCalendar(NOW)).toBe(4);
  expect(deleted().map((p) => p.split("/").pop())).toEqual(["E1", "E2", "E3", "E4"]);
  expect(h.updates.every(([event]) => event === null)).toBe(true);
});

test("Outlook down: nothing breaks and the next run adds it; an event that can't be kept is taken out again", async () => {
  h.rows = [reservation(), reservation()];
  h.outlookDown = true;
  expect(await syncDueCalendar(NOW)).toBe(0);
  expect(posted()).toHaveLength(1); // it stops asking
  expect(h.updates).toEqual([]);

  h.outlook = [];
  h.outlookDown = false;
  h.saveFails = true;
  h.rows = [reservation()];
  expect(await syncDueCalendar(NOW)).toBe(0);
  expect(deleted()).toHaveLength(1);
});

test("never in tests or on a laptop (mock bookings)", async () => {
  vi.stubEnv("BOOKING_PROVIDER", "mock");
  h.rows = [reservation()];
  expect(await syncDueCalendar(NOW)).toBe(0);
  expect(h.outlook).toEqual([]);
});
