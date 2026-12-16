import { drizzle } from "drizzle-orm/pg-proxy";
import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { bookings, galleries } from "@/lib/db/schema";

/**
 * A family's finished video (owner, Dec 12: Tiny Life at Home). The real queries run against a fake Postgres with one
 * delivered gallery; OneDrive is faked too. Who can open it, and that it waits while the photos carry the logo.
 */
const ID = "11111111-1111-4111-8111-111111111111";
const h = vi.hoisted(() => ({ g: {} as Record<string, unknown>, paid: false, videos: [] as { id: string; name: string; size: number }[], listed: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const db = drizzle(async (sql) => {
    if (!/from "galleries" inner join "bookings"/.test(sql)) return { rows: [] };
    const now = "2026-12-12 12:00:00+00";
    const g: Record<string, unknown> = { id: ID, bookingId: ID, stage: "final", finalWatermark: true, finalDownloads: true, createdAt: now, updatedAt: now, ...h.g };
    const b: Record<string, unknown> = { id: ID, bookingReference: "TH-1", parentName: "Ana Lopez", email: "ana@example.com", sessionDate: "2026-12-10", packageName: "Tiny Life at Home", locale: "en", sessionStart: now, sessionEnd: now, createdAt: now, updatedAt: now };
    return { rows: [[...Object.keys(getTableColumns(galleries)).map((k) => g[k] ?? null), ...Object.keys(getTableColumns(bookings)).map((k) => b[k] ?? null)]] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});
vi.mock("@/lib/booking/after-session", () => ({ balanceDueCents: async () => (h.paid ? 0 : 19900), isPaid: async () => h.paid }));
vi.mock("@/lib/gallery/drive", () => ({
  listPhotos: async () => [{ id: "E1", name: "E1.jpg", section: null }],
  listVideos: async () => {
    h.listed++;
    if (!h.videos.length) throw new Error("itemNotFound");
    return h.videos;
  },
  downloadUrl: async (id: string) => ({ name: `${id}.mp4`, url: `https://x.sharepoint.com/${id}` }),
  driveProblem: () => "OneDrive couldn't find the folder.",
}));
vi.mock("@/lib/monitoring/report", () => ({ reportFailure: async () => undefined }));

const load = () => import("@/lib/gallery/family");
beforeEach(() => {
  vi.resetModules();
  Object.assign(h, { g: { finalFolderId: "FINAL", videoFolderId: "VIDEO" }, paid: true, videos: [{ id: "V1", name: "Luna.mp4", size: 5 }], listed: 0 });
});

describe("the finished video", () => {
  test("paid: it plays from OneDrive's own address, and can be downloaded with the photos", async () => {
    const { downloadsFor, familyVideo } = await load();
    expect(await familyVideo("hash", ID, "V1")).toBe("https://x.sharepoint.com/V1");
    expect((await downloadsFor("hash", ID, ["V1", "E1", "OTHER"])).map((f) => f.id)).toEqual(["E1", "V1"]);
  });

  test("not paid: it waits (a video can't carry the logo) until they pay, or the owner turns the watermark off", async () => {
    h.paid = false;
    const { downloadsFor, familyPhoto, familyVideo } = await load();
    await expect(familyVideo("hash", ID, "V1")).rejects.toMatchObject({ code: "unpaid" });
    await expect(downloadsFor("hash", ID, ["V1"])).rejects.toMatchObject({ code: "unpaid" });
    // its still picture shows, with the logo
    expect(await familyPhoto("hash", ID, "V1", false)).toEqual({ watermark: true, final: true });
    h.g.finalWatermark = false;
    expect(await familyVideo("hash", ID, "V1")).toBe("https://x.sharepoint.com/V1");
    await expect(downloadsFor("hash", ID, ["V1"])).rejects.toMatchObject({ code: "unpaid" });
  });

  test("only their own video, only while the gallery is open", async () => {
    const { familyVideo } = await load();
    await expect(familyVideo("hash", ID, "SOMEONE-ELSES")).rejects.toMatchObject({ code: "photo" });
    h.g.stage = "editing";
    await expect(familyVideo("hash", ID, "V1")).rejects.toMatchObject({ code: "closed" });
    h.g.stage = "closed";
    await expect(familyVideo("hash", ID, "V1")).rejects.toMatchObject({ code: "closed" });
  });

  test("the family link: view only, and no video at all while the photos are marked", async () => {
    const { familyLinkView, linkVideo } = await load();
    const token = "A".repeat(32);
    expect(await familyLinkView(token)).toMatchObject({ state: "ok", videos: ["V1"] });
    expect(await linkVideo(token, "V1")).toBe("https://x.sharepoint.com/V1");
    h.paid = false;
    expect(await familyLinkView(token)).toMatchObject({ marked: true, videos: [] });
    await expect(linkVideo(token, "V1")).rejects.toMatchObject({ code: "unpaid" });
  });

  test("a problem with the video folder never hides the photos; families without one never ask OneDrive for it", async () => {
    h.videos = [];
    const { familyLinkView } = await load();
    expect(await familyLinkView("A".repeat(32))).toMatchObject({ state: "ok", photos: [{ id: "E1", section: null }], videos: [] });
    expect(h.listed).toBe(1);
    h.g.videoFolderId = null;
    await familyLinkView("A".repeat(32));
    expect(h.listed).toBe(1);
  });
});
