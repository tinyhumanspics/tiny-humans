import { drizzle } from "drizzle-orm/pg-proxy";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/**
 * Your own to-dos go in the Outlook calendar, like confirmed sessions (owner, Dec 16). The real code runs against a fake
 * Postgres and a fake Outlook: a to-do with a day becomes a free event (never a booking time) with the alert at its
 * time, 9:00 am without one; done or deleted takes it out, put back brings it back.
 */
const ID = "6c6c6c6c-0000-4000-8000-000000000001";
const h = vi.hoisted(() => ({
  sql: [] as { sql: string; params: unknown[] }[],
  outlook: [] as { path: string; method: string; body: Record<string, unknown> | null }[],
  outlookDown: false,
  row: null as unknown[] | null,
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
    return init.method === "POST" ? { id: "EVENT-1" } : undefined;
  }),
}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql, params) => {
    h.sql.push({ sql, params });
    if (/^insert into "owner_todos"/.test(sql)) return { rows: [[ID]] };
    if (/^delete from "owner_todos"/.test(sql)) return { rows: [["EVENT-1"]] };
    if (/^select .* from "owner_todos" where "owner_todos"\."id" = /.test(sql)) return { rows: h.row ? [h.row] : [] };
    return { rows: [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { addOwnTodo, removeOwnTodo, setTodoDone } from "@/lib/todo/server";

const NOW = new Date("2026-12-16T14:00:00Z"); // Wed, Dec 16, 9:00 am Miami
const posted = () => h.outlook.filter((c) => c.method === "POST");
const deleted = () => h.outlook.filter((c) => c.method === "DELETE").map((c) => c.path);

beforeEach(() => {
  h.sql = [];
  h.outlook = [];
  h.outlookDown = false;
  h.row = null;
  vi.stubEnv("BOOKING_PROVIDER", "outlook");
  vi.stubEnv("MICROSOFT_TENANT_ID", "t");
  vi.stubEnv("MICROSOFT_CLIENT_ID", "c");
  vi.stubEnv("MICROSOFT_CLIENT_SECRET", "s");
});
afterEach(() => vi.unstubAllEnvs());

test("a to-do on Fri, Dec 18 at 3:30 pm: a free half hour in the sessions' calendar, alert at 3:30, its event kept", async () => {
  expect(await addOwnTodo("Buy more newborn wraps", "2026-12-18", "15:30", NOW)).toBe("added");
  expect(posted()).toEqual([
    {
      path: "/users/admin%40tinyhumans.photography/events",
      method: "POST",
      body: expect.objectContaining({
        subject: "To do: Buy more newborn wraps",
        start: { dateTime: "2026-12-18T15:30:00", timeZone: "Eastern Standard Time" },
        end: { dateTime: "2026-12-18T16:00:00", timeZone: "Eastern Standard Time" },
        showAs: "free",
        isReminderOn: true,
        reminderMinutesBeforeStart: 0,
        categories: ["Tiny Humans"],
      }),
    },
  ]);
  const keep = h.sql.find((q) => q.sql.startsWith('update "owner_todos" set "calendar_event_id"'))!;
  expect(keep.params).toEqual(["EVENT-1", ID]);
});

test("no time: 9:00 am; 11:45 pm runs past midnight; no day: nothing for the calendar", async () => {
  await addOwnTodo("Order props", "2026-12-18", null, NOW);
  await addOwnTodo("Back up the cards", "2026-12-18", "23:45", NOW);
  expect(posted().map((c) => [c.body!.start, c.body!.end])).toEqual([
    [
      { dateTime: "2026-12-18T09:00:00", timeZone: "Eastern Standard Time" },
      { dateTime: "2026-12-18T09:30:00", timeZone: "Eastern Standard Time" },
    ],
    [
      { dateTime: "2026-12-18T23:45:00", timeZone: "Eastern Standard Time" },
      { dateTime: "2026-12-19T00:15:00", timeZone: "Eastern Standard Time" },
    ],
  ]);
  h.outlook = [];
  expect(await addOwnTodo("Call the print lab", null, null, NOW)).toBeNull();
  expect(h.outlook).toEqual([]);
});

test("the to-do is saved even when Outlook doesn't answer, and never in tests or on a laptop (mock bookings)", async () => {
  h.outlookDown = true;
  expect(await addOwnTodo("Buy more newborn wraps", "2026-12-18", null, NOW)).toBe("failed");
  expect(h.sql.filter((q) => q.sql.startsWith('insert into "owner_todos"'))).toHaveLength(1);
  expect(h.sql.some((q) => q.sql.includes('"calendar_event_id" = $'))).toBe(false);

  h.outlook = [];
  vi.stubEnv("BOOKING_PROVIDER", "mock");
  expect(await addOwnTodo("Buy more newborn wraps", "2026-12-18", null, NOW)).toBe("off");
  expect(h.outlook).toEqual([]);
});

test("deleting it, or ticking it done, takes it out of the calendar; Put back brings it back while its day is ahead", async () => {
  await removeOwnTodo(ID);
  expect(deleted()).toEqual(["/users/admin%40tinyhumans.photography/events/EVENT-1"]);

  h.outlook = [];
  h.row = [ID, "Buy more newborn wraps", "2026-12-18", "15:30", "EVENT-1", null, "2026-12-16 13:00:00+00"];
  await setTodoDone(`own:${ID}`, "Buy more newborn wraps", true, NOW);
  expect(deleted()).toEqual(["/users/admin%40tinyhumans.photography/events/EVENT-1"]);
  expect(h.sql.find((q) => q.sql.startsWith('update "owner_todos"'))!.sql).toContain('"calendar_event_id" = $');

  h.outlook = [];
  h.row = [ID, "Buy more newborn wraps", "2026-12-18", "15:30", null, "2026-12-16 15:00:00+00", "2026-12-16 13:00:00+00"];
  await setTodoDone(`own:${ID}`, "Buy more newborn wraps", false, NOW);
  expect(posted().map((c) => c.body!.start)).toEqual([{ dateTime: "2026-12-18T15:30:00", timeZone: "Eastern Standard Time" }]);

  // its day has passed: back on the list, not in the calendar
  h.outlook = [];
  h.row = [ID, "Buy more newborn wraps", "2026-12-14", null, null, "2026-12-16 15:00:00+00", "2026-12-16 13:00:00+00"];
  await setTodoDone(`own:${ID}`, "Buy more newborn wraps", false, NOW);
  expect(h.outlook).toEqual([]);
});
