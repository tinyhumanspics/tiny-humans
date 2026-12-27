import { drizzle } from "drizzle-orm/pg-proxy";
import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { bookings, galleries, galleryPicks } from "@/lib/db/schema";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

/**
 * "Ask them to pay first" (owner, Dec 26): while a family owes their balance, the sneak peek shows small previews and
 * hearts, but the server doesn't give a photo full screen, take their picks or hand out files until it's paid. The real
 * queries run against a fake Postgres with one gallery; OneDrive is faked too.
 */
const ID = "11111111-1111-4111-8111-111111111111";
const h = vi.hoisted(() => ({ g: {} as Record<string, unknown>, paid: false, wrote: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const now = "2026-12-26 12:00:00+00";
  const row = (table: Parameters<typeof getTableColumns>[0], v: Record<string, unknown>) => Object.keys(getTableColumns(table)).map((k) => v[k] ?? null);
  const db = drizzle(async (sql) => {
    if (!/^select/i.test(sql)) h.wrote.push(sql);
    if (/from "gallery_picks"/.test(sql)) return { rows: [row(galleryPicks, { galleryId: ID, itemId: "P1", fileName: "DSC1.ARW", bw: false, createdAt: now })] };
    if (!/from "galleries" inner join "bookings"/.test(sql)) return { rows: [] };
    const g = { id: ID, bookingId: ID, stage: "peek", payFirst: true, watermark: true, finalWatermark: true, finalDownloads: true, pickLimit: 5, peekFolderId: "PEEK", createdAt: now, updatedAt: now, ...h.g };
    const b = { id: ID, bookingReference: "TH-1", parentName: "Ana Lopez", email: "ana@example.com", sessionDate: "2026-12-20", packageName: "Our Little Story", locale: "en", sessionStart: now, sessionEnd: now, createdAt: now, updatedAt: now };
    return { rows: [[...row(galleries, g), ...row(bookings, b)]] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});
vi.mock("@/lib/booking/after-session", () => ({ balanceDueCents: async () => (h.paid ? 0 : 24900), isPaid: async () => h.paid }));
vi.mock("@/lib/gallery/drive", () => ({
  listPhotos: async () => [{ id: "P1", name: "DSC1.ARW", section: null }],
  listVideos: async () => [],
  downloadUrl: async (id: string) => ({ name: `${id}.ARW`, url: `https://x.sharepoint.com/${id}` }),
  driveProblem: () => "",
}));
vi.mock("@/lib/monitoring/report", () => ({ reportFailure: async () => undefined }));

const load = () => import("@/lib/gallery/family");
beforeEach(() => {
  vi.resetModules();
  Object.assign(h, { g: {}, paid: false, wrote: [] });
});

describe("they still owe their balance", () => {
  test("small previews show; the same photo full screen waits until they pay", async () => {
    const { familyPhoto } = await load();
    expect(await familyPhoto("hash", ID, "P1", false, false)).toEqual({ watermark: true, final: false, raw: true });
    await expect(familyPhoto("hash", ID, "P1", false, true)).rejects.toMatchObject({ code: "unpaid" });
    h.paid = true;
    expect(await familyPhoto("hash", ID, "P1", false, true)).toEqual({ watermark: true, final: false, raw: true });
  });

  test("sending their picks waits too, and nothing is saved", async () => {
    const { sendPicks } = await load();
    await expect(sendPicks("hash", ID, "en")).rejects.toMatchObject({ code: "unpaid" });
    expect(h.wrote).toEqual([]);
  });

  test("so do the RAW files", async () => {
    h.g.peekDownloads = true;
    const { downloadsFor } = await load();
    await expect(downloadsFor("hash", ID, ["P1"])).rejects.toMatchObject({ code: "unpaid" });
    h.paid = true;
    expect((await downloadsFor("hash", ID, ["P1"])).map((f) => f.id)).toEqual(["P1"]);
  });

  test("the owner turned it off for them (they paid by cash): everything opens", async () => {
    Object.assign(h.g, { payFirst: false, peekDownloads: true });
    const { downloadsFor, familyPhoto } = await load();
    expect(await familyPhoto("hash", ID, "P1", false, true)).toMatchObject({ watermark: true });
    expect(await downloadsFor("hash", ID, ["P1"])).toHaveLength(1);
  });
});

test("the pop-up says the same in English and Spanish, with no dashes", () => {
  for (const k of ["paySeeH", "paySendH", "paySaveH", "payFirstP", "payFirstPFull", "payFirstB"] as const) {
    for (const m of [en.gallery, es.gallery]) expect(m[k]).not.toMatch(/[—–]/);
    expect(es.gallery[k].match(/\{\w+\}/g)).toEqual(en.gallery[k].match(/\{\w+\}/g));
  }
  expect(Object.keys(es.pay.gallery)).toEqual(Object.keys(en.pay.gallery));
});
