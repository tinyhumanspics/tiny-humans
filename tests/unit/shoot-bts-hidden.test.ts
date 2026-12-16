import { drizzle } from "drizzle-orm/pg-proxy";
import { getTableColumns } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { shootInspo, shoots } from "@/lib/db/schema";

/**
 * BTS ideas were removed from Shoots (owner, Dec 16), but their rows stay in the database. The real queries run against
 * a fake Postgres that still holds a BTS idea, a BTS section and a tick on that idea: none of them reaches the day sheet.
 */
const SHOOT = "0b6f5a3e-1111-4222-8333-944455556666";
const INSPO = "11111111-1111-4111-8111-111111111111";
const BTS = "22222222-2222-4222-8222-222222222222";
const h = vi.hoisted(() => ({ asked: [] as unknown[][] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const now = "2026-12-01 12:00:00+00";
  const row = (columns: object, values: Record<string, unknown>) => Object.keys(columns).map((k) => values[k] ?? null);
  const item = (id: string, group: string, caption: string) => row(getTableColumns(shootInspo), { id, shootId: SHOOT, group, type: "note", caption, sort: 0, createdAt: now });
  const db = drizzle(async (sql, params) => {
    h.asked.push(params);
    if (/from "shoots" where/.test(sql)) {
      return { rows: [row(getTableColumns(shoots), { id: SHOOT, kind: "styled", date: "2026-12-20", startTime: "10:00", title: "Set test", confirm: [], bringExtra: [], createdAt: now, updatedAt: now })] };
    }
    if (/from "shoot_inspo" where "shoot_inspo"."shoot_id" in/.test(sql)) return { rows: [item(INSPO, "inspo", "Basket nap"), item(BTS, "bts", "Camera-back reveal")] };
    // db.execute() answers like Neon's driver, with `rows` (pg-proxy hands back what it gets here as is)
    if (/from "shoot_sections"/.test(sql)) {
      const rows = [{ id: "aaaaaaaa-1111-4111-8111-111111111111", shoot_id: SHOOT, group: "inspo", name: "Outfit 2", sort: 0 }, { id: "bbbbbbbb-1111-4111-8111-111111111111", shoot_id: SHOOT, group: "bts", name: "Reel ideas", sort: 1 }];
      return { rows: Object.assign([], { rows }) };
    }
    if (/from "shoot_ticks"/.test(sql)) return { rows: [[`inspo:${INSPO}`], [`inspo:${BTS}`]] };
    return { rows: [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { getDaySheet } from "@/lib/shoots/server";

test("a BTS idea, section or tick left in the database never shows, counts or ticks on the day sheet", async () => {
  const day = await getDaySheet("2026-12-20");
  const [shoot] = day.shoots;
  expect(shoot.inspo.map((i) => i.caption)).toEqual(["Basket nap"]);
  expect(shoot.inspoCount).toBe(1);
  expect(shoot.sections.map((s) => s.name)).toEqual(["Outfit 2"]);
  expect({ ticked: day.ticked, total: day.total }).toEqual({ ticked: 1, total: 1 });
  // and nothing more is looked up about it (who's in it, its section)
  expect(h.asked.filter((params) => params.includes(BTS))).toEqual([]);
});
