import { drizzle } from "drizzle-orm/pg-proxy";
import { beforeEach, expect, test, vi } from "vitest";

/**
 * Leads → Confirmed lists and counts the rescheduled sessions too (they keep their Rescheduled tag); Rescheduled is
 * only those (owner, Dec 12). The real queries run against a fake Postgres that answers the status counts.
 */
const h = vi.hoisted(() => ({ asked: [] as { sql: string; params: unknown[] }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql, params) => {
    h.asked.push({ sql, params });
    if (!/^select "status", count\(\*\) from "bookings"/.test(sql)) return { rows: [] };
    // every booking: 5 confirmed, 2 rescheduled, 1 cancelled; more than 10 days ago ("Past"): 2 confirmed, 1 rescheduled
    return { rows: sql.includes(" where ") ? [["confirmed", 2], ["rescheduled", 1]] : [["confirmed", 5], ["rescheduled", 2], ["cancelled", 1]] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { listLeads } from "@/lib/leads/server";

/** The statuses the list itself asks the database for. */
const listed = () => {
  const list = h.asked.find((q) => /from "bookings" where .* order by .* limit/.test(q.sql))!;
  return list.params.filter((p) => ["pending", "confirmed", "rescheduled", "cancelled"].includes(p as string));
};

beforeEach(() => {
  h.asked = [];
});

test("Confirmed: the rescheduled sessions are in the list and in its number", async () => {
  const { counts, total } = await listLeads("confirmed");
  expect(listed()).toEqual(["confirmed", "rescheduled"]);
  expect(counts).toMatchObject({ all: 7, confirmed: 4, rescheduled: 1, past: 3, cancelled: 1 });
  expect(total).toBe(4);
});

test("Rescheduled: only the rescheduled ones", async () => {
  const { total } = await listLeads("rescheduled");
  expect(listed()).toEqual(["rescheduled"]);
  expect(total).toBe(1);
});
