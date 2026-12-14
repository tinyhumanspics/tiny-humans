import { drizzle } from "drizzle-orm/pg-proxy";
import { beforeEach, expect, test, vi } from "vitest";

/**
 * Owner, Dec 13: Leads → Not paid lists only the families whose time is held, the ones the dashboard counts as "waiting
 * for the deposit"; Shoots and the dashboard's Coming up show only confirmed or rescheduled sessions with the deposit
 * paid. The real queries run against a fake Postgres that keeps what it was asked.
 */
const h = vi.hoisted(() => ({ asked: [] as { sql: string; params: unknown[] }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql, params) => {
    h.asked.push({ sql, params });
    return { rows: /^select count\(\*\) from "bookings" where/.test(sql) ? [[2]] : [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { getDashboard } from "@/lib/admin/dashboard";
import { listLeads } from "@/lib/leads/server";
import { bookingShootsBetween } from "@/lib/shoots/booking-source";

const STATUSES = ["pending", "confirmed", "rescheduled", "cancelled"];
const statusesIn = (q: { params: unknown[] }) => q.params.filter((p) => STATUSES.includes(p as string));
const DEPOSIT_MISSING = /not exists \(select 1 from "booking_deposits" d where d\.booking_id = "bookings"\."id" and d\.amount_cents > 0 and d\.status not in \('paid', 'refunded'\)/;

beforeEach(() => {
  h.asked = [];
});

test("Not paid lists and counts only the times held now, never a hold that ran out (it's under Cancelled)", async () => {
  const { counts, total } = await listLeads("not_paid");
  const list = h.asked.find((q) => /from "bookings" where .* order by .* limit/.test(q.sql))!;
  expect(statusesIn(list)).toEqual(["pending"]);
  expect(list.sql).toMatch(/where \("bookings"\."status" = \$1 and "bookings"\."session_start" > \$2\)/);
  expect([counts.not_paid, total]).toEqual([2, 2]);
});

test("Shoots: only confirmed or rescheduled sessions, and not the ones missing their deposit", async () => {
  await bookingShootsBetween("2026-12-13", "2026-12-31");
  expect(statusesIn(h.asked[0])).toEqual(["confirmed", "rescheduled"]);
  expect(h.asked[0].sql).toMatch(DEPOSIT_MISSING);
});

test("the dashboard's Coming up follows the same rule", async () => {
  await getDashboard({ from: "2026-12-01", to: "2026-12-31" });
  const upcoming = h.asked.find((q) => q.sql.includes('"location_address"'))!;
  expect(statusesIn(upcoming)).toEqual(["confirmed", "rescheduled"]);
  expect(upcoming.sql).toMatch(DEPOSIT_MISSING);
});
