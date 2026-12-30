import { createHash } from "node:crypto";
import { drizzle } from "drizzle-orm/pg-proxy";
import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { sneakPeekEmail } from "@/emails/AfterSession";
import { internalPicksInEmail } from "@/emails/Internal";
import { bookings, galleries, galleryPicks } from "@/lib/db/schema";
import { boardPlace } from "@/lib/gallery/board-rules";
import { allIn, bwPast, hasSecond, isSplit, ownPicks, parentsLine, shareOf, stageFor, type Who } from "@/lib/gallery/parents";
import { extrasUrl, verifyExtrasLink } from "@/lib/payments/link";

/**
 * Two parents on one gallery (owner, Dec 27): they pick together (one list), or split the photos (each their own
 * number, and nobody changes the other's). The rules on their own, then the real queries against a fake Postgres.
 */
const ID = "11111111-1111-4111-8111-111111111111";
const NOW = "2026-12-27 12:00:00+00";
/** What each parent's sign-in cookie holds: their email, hashed. */
const hashOf = (email: string) => createHash("sha256").update(email).digest("hex");
const [ANA, DANIEL] = [hashOf("ana@example.com"), hashOf("daniel@example.com")];
type Pick = { itemId: string; who: Who; sentAt?: string | null; bw?: boolean };
const h = vi.hoisted(() => ({ g: {} as Record<string, unknown>, picks: [] as { itemId: string; who: string; sentAt?: string | null; bw?: boolean }[], wrote: [] as { sql: string; params: unknown[] }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (original) => {
  const row = (table: Parameters<typeof getTableColumns>[0], v: Record<string, unknown>) => Object.keys(getTableColumns(table)).map((k) => v[k] ?? null);
  const db = drizzle(async (sql, params) => {
    if (/^insert into "gallery_picks"/i.test(sql)) h.picks.push({ itemId: String(params.find((p) => /^P\d$/.test(String(p)))), who: params.includes("second") ? "second" : "first" });
    if (!/^select/i.test(sql)) h.wrote.push({ sql, params });
    if (/from "gallery_picks"/.test(sql)) return { rows: h.picks.map((p) => row(galleryPicks, { galleryId: ID, fileName: `${p.itemId}.ARW`, bw: false, createdAt: NOW, ...p })) };
    if (!/from "galleries"/.test(sql)) return { rows: [] };
    const g = { id: ID, bookingId: ID, stage: "peek", payFirst: false, watermark: true, finalWatermark: true, finalDownloads: true, pickLimit: 4, clientFolderId: "CLIENT", peekFolderId: "PEEK", secondName: "Daniel Ruiz", secondEmail: "daniel@example.com", secondSplit: false, createdAt: NOW, updatedAt: NOW, ...h.g };
    const b = { id: ID, bookingReference: "TH-1", parentName: "Ana Lopez", email: "ana@example.com", sessionDate: "2026-12-20", packageName: "Our Little Story", locale: "en", sessionStart: NOW, sessionEnd: NOW, createdAt: NOW, updatedAt: NOW };
    return { rows: [/inner join "bookings"/.test(sql) ? [...row(galleries, g), ...row(bookings, b)] : row(galleries, g)] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});
vi.mock("@/lib/booking/after-session", () => ({ balanceDueCents: async () => 0, isPaid: async () => true }));
vi.mock("@/lib/gallery/drive", () => ({
  listPhotos: async () => [1, 2, 3, 4, 5, 6].map((n) => ({ id: `P${n}`, name: `P${n}.ARW`, section: null })),
  listVideos: async () => [],
  downloadUrl: async (id: string) => ({ name: `${id}.ARW`, url: `https://x.sharepoint.com/${id}` }),
  driveProblem: () => "",
}));
vi.mock("@/lib/monitoring/report", () => ({ reportFailure: async () => undefined }));

const load = () => import("@/lib/gallery/family");
beforeEach(() => {
  vi.resetModules();
  Object.assign(h, { g: {}, picks: [], wrote: [] });
});

describe("the rules", () => {
  const none = { secondName: null, secondEmail: null, secondSplit: false, secondPickLimit: null };
  const two = { ...none, secondName: "Daniel Ruiz", secondEmail: "d@example.com" };
  const picks = [
    { id: 1, who: "first" as Who, sentAt: null, bw: true },
    { id: 2, who: "second" as Who, sentAt: null, bw: true },
  ];

  test("one parent, two who pick together, two who split", () => {
    expect([hasSecond(none), isSplit({ ...none, secondSplit: true })]).toEqual([false, false]);
    expect([hasSecond(two), isSplit(two), isSplit({ ...two, secondSplit: true })]).toEqual([true, false, true]);
    expect(ownPicks(picks, "second", false).map((p) => p.id)).toEqual([1, 2]);
    expect(ownPicks(picks, "second", true).map((p) => p.id)).toEqual([2]);
  });

  test("split: the numbers add up to the family's, and extra photos go to whoever bought them", () => {
    const all = { base: 20, extras: 5, total: 25, full: false };
    expect(shareOf(all, "first", 8, 5)).toEqual({ base: 12, extras: 5, total: 17, full: false });
    expect(shareOf(all, "second", 8, 0)).toEqual({ base: 8, extras: 0, total: 8, full: false });
    // the family's number went down under the second parent's: never negative
    expect(shareOf({ ...all, base: 6 }, "first", 8, 0).total).toBe(0);
  });

  test("split: each parent goes at their own pace, and editing starts when both sent", () => {
    expect(stageFor("peek", { split: true, sent: 3, number: 10 })).toBe("editing");
    expect(stageFor("editing", { split: true, sent: 0, number: 10 })).toBe("peek");
    expect(stageFor("peek", { split: false, sent: 3, number: 10 })).toBe("peek");
    expect(stageFor("final", { split: true, sent: 0, number: 10 })).toBe("final");
    const at = new Date();
    const half = [{ who: "first" as Who, sentAt: at }, { who: "second" as Who, sentAt: null }];
    expect(allIn(half, true, { first: 10, second: 10 })).toBe(false);
    expect(allIn(half.map((p) => ({ ...p, sentAt: at })), true, { first: 10, second: 10 })).toBe(true);
    // together, one Send is enough; and a parent with nothing to choose holds nobody up
    expect(allIn(half, false, { first: 10, second: 10 })).toBe(true);
    expect(allIn(half, true, { first: 10, second: 0 })).toBe(true);
  });

  test("black and white: the free ones are shared, or each parent's own when they split", () => {
    const terms = { free: 1, priceCents: 500 };
    expect(bwPast(picks, false, terms)).toBe(1);
    expect(bwPast(picks, true, terms)).toBe(0);
  });

  test("the owner's line, on their gallery and on Galleries", () => {
    const line = parentsLine({ first: { name: "Ana", number: 10, chosen: 10, sent: 10 }, second: { name: "Daniel", number: 10, chosen: 4, sent: 0 } });
    expect(line).toBe("Ana sent 10 · Daniel 4 of 10 chosen");
    const facts = { stage: "peek", closed: false, cleanedUp: false, finalOnly: false, full: false, pixieset: false, hasFolder: true, sessionDate: "2026-12-20", sessionEnded: true, sneakPeekDay: "2026-12-22", picksDay: null, closesDay: null, chosen: 14, sent: 10, toFinish: 10, total: 20, late: 0, round: 1, finalCount: null, paid: null };
    expect(boardPlace({ ...facts, parents: line }, "2026-12-27")).toEqual({ lane: "waiting", detail: line, tag: "1 of 2 sent", urgent: false });
    expect(boardPlace(facts, "2026-12-27")?.detail).toBe("14 of 20 chosen · sneak peek sent Dec 22");
  });
});

describe("choosing", () => {
  const chosen = (...list: Pick[]) => (h.picks = list);

  test("together: both see and change the same list, up to the family's number", async () => {
    chosen({ itemId: "P1", who: "first" }, { itemId: "P2", who: "second" });
    const { setPick } = await load();
    expect(await setPick(DANIEL, ID, "P3", true)).toEqual({ picks: ["P1", "P2", "P3"], limit: 4, bw: [], theirs: ["P1"] });
    expect(h.wrote[0].params).toContain("second");
    // and can unpick the other one's
    expect((await setPick(DANIEL, ID, "P1", false)).picks).toEqual(["P2", "P3"]);
  });

  test("split: their own number, and the other one's photo can't be chosen or removed", async () => {
    Object.assign(h.g, { secondSplit: true, secondPickLimit: 1 });
    chosen({ itemId: "P1", who: "first" });
    const { setPick } = await load();
    await expect(setPick(DANIEL, ID, "P1", true)).rejects.toMatchObject({ code: "other" });
    await expect(setPick(DANIEL, ID, "P1", false)).rejects.toMatchObject({ code: "other" });
    expect(h.wrote).toEqual([]);
    expect(await setPick(DANIEL, ID, "P2", true)).toEqual({ picks: ["P2"], limit: 1, bw: [], theirs: ["P1"] });
    await expect(setPick(DANIEL, ID, "P3", true)).rejects.toMatchObject({ code: "full", limit: 1 });
  });

  test("what each one sees: their name, their number, and where the other one is", async () => {
    Object.assign(h.g, { secondSplit: true, secondPickLimit: 1 });
    chosen({ itemId: "P1", who: "first", sentAt: NOW }, { itemId: "P2", who: "first", sentAt: NOW });
    const { familyGallery } = await load();
    const ana = await familyGallery(ANA, ID, "en");
    expect(ana).toMatchObject({ parentName: "Ana", stage: "editing", limit: 3, picks: ["P1", "P2"], partner: { name: "Daniel", second: false, split: true, limit: 1, picks: [], sent: false, waiting: true } });
    const daniel = await familyGallery(DANIEL, ID, "en");
    expect(daniel).toMatchObject({ parentName: "Daniel", stage: "peek", choosing: true, limit: 1, picks: [], sent: [], partner: { name: "Ana", second: true, picks: ["P1", "P2"], sent: true, waiting: false } });
    // the review and the release stay with the parent who booked
    expect([daniel.review, daniel.portfolioUrl]).toEqual([null, null]);
  });

  test("the owner switches them from split to together: if one already sent, editing starts (nobody waits for the other)", async () => {
    Object.assign(h.g, { secondSplit: true, secondPickLimit: 1 });
    const booking = { id: ID, email: "ana@example.com", parentName: "Ana Lopez", bookingReference: "TH-1" } as typeof bookings.$inferSelect;
    const { setSecondParent } = await import("@/lib/gallery/server");
    const toEditing = () => h.wrote.filter((w) => /^update "galleries"/.test(w.sql) && w.params.includes("editing")).length;
    const together = { name: "Daniel Ruiz", email: "daniel@example.com", split: null };
    await setSecondParent(booking, together);
    expect([h.wrote.length, toEditing()]).toEqual([1, 0]);
    chosen({ itemId: "P1", who: "first", sentAt: NOW });
    await setSecondParent(booking, together);
    expect(toEditing()).toBe(1);
    // still split (only the numbers changed): the other one is still choosing
    await setSecondParent(booking, { ...together, split: { first: 2, second: 2 } });
    expect(toEditing()).toBe(1);
  });

  test("no second parent: nothing changes", async () => {
    Object.assign(h.g, { secondName: null, secondEmail: null });
    chosen({ itemId: "P1", who: "first" });
    const { familyGallery, setPick } = await load();
    expect((await familyGallery(ANA, ID, "en")).partner).toBeNull();
    expect(await setPick(ANA, ID, "P2", true)).toEqual({ picks: ["P1", "P2"], limit: 4, bw: [], theirs: [] });
  });
});

describe("the owner's preview (\"See what they see\")", () => {
  test("before delivery, their normal picks aren't called extra photos (owner, Dec 29); after it, only what came since", async () => {
    Object.assign(h.g, { stage: "editing", finalFolderId: "FINAL" });
    h.picks = ["P1", "P2", "P3"].map((itemId) => ({ itemId, who: "first", sentAt: NOW }));
    const booking = { id: ID, email: "ana@example.com", parentName: "Ana Lopez", bookingReference: "TH-1", locale: "en" } as typeof bookings.$inferSelect;
    const { ownerPreview } = await load();
    const pending = async () => (await ownerPreview(booking))?.gallery.final?.pending;
    expect(await pending()).toBe(0);
    Object.assign(h.g, { stage: "final", deliveredAt: "2026-12-28 12:00:00+00", closesAt: "2099-01-01 12:00:00+00" });
    expect(await pending()).toBe(0);
    h.picks.push({ itemId: "P4", who: "first", sentAt: "2026-12-29 12:00:00+00" });
    expect(await pending()).toBe(1);
  });
});

describe("the emails", () => {
  const details = { reference: "TH-1", parentName: "Daniel Ruiz", babyName: "Leo", bundleName: "Our Little Story" };
  const opts = { themeId: "default", galleryUrl: "https://www.tinyhumans.photography/gallery", favorites: "10", amountCents: 24900, paid: false, payFirst: true, images: "inline" as const };

  test("the second parent's sneak peek: their name, their number, no pay button and no amount", async () => {
    const mail = await sneakPeekEmail(details, { ...opts, two: { other: "Ana", theirs: "10", second: true } });
    expect(mail.subject).toBe("Your sneak peek is here, Daniel! Choose your 10 favorites");
    expect(mail.text).toContain("Ana can open this gallery too. You choose 10 and Ana chooses 10, and each of you sends your own.");
    expect(mail.text).toContain("Open it with this email address");
    expect(mail.text).toContain("There's still a balance to pay for this session.");
    for (const part of [mail.text, mail.html]) expect(part).not.toMatch(/\$249|\/pay\?/);
  });

  test("the first one keeps theirs, plus how they choose; one parent reads the same as before", async () => {
    const two = await sneakPeekEmail({ ...details, parentName: "Ana Lopez" }, { ...opts, favorites: "20", payUrl: "https://www.tinyhumans.photography/pay?b=TH-1", two: { other: "Daniel", theirs: null } });
    expect(two.text).toContain("Daniel can open this gallery too. You share one list of 20, so you both see the same hearts.");
    expect(two.text).toContain("$249");
    const one = await sneakPeekEmail(details, { ...opts, payUrl: "https://www.tinyhumans.photography/pay?b=TH-1" });
    expect(one.text).not.toMatch(/can open this gallery too|this email address/);
    const es = await sneakPeekEmail(details, { ...opts, locale: "es", two: { other: "Ana", theirs: null, second: true } });
    expect(es.text).toContain("Ana también puede abrir esta galería.");
  });

  test("Picks in: who sent them and who's still choosing", async () => {
    const base = { reference: "TH-1", parentName: "Ana Lopez", babyName: "Leo", bundleName: "Our Little Story", again: false, sentNow: 10, sentTotal: 10, limit: 10, bought: [], folder: "x", leadUrl: "https://example.com", at: new Date(NOW) };
    const half = await internalPicksInEmail({ ...base, chosenBy: { name: "Daniel Ruiz", split: true, waitingFor: "Ana" } });
    expect(half.subject).toBe("Picks in: Daniel Ruiz chose 10 photos (Baby Leo)");
    expect(half.text).toContain("Ana hasn't sent theirs yet.");
    expect(half.text).toContain("Sent by: Daniel Ruiz (they split the photos)");
    expect(half.html).not.toContain("Time to edit!");
    expect((await internalPicksInEmail({ ...base, chosenBy: null })).text).not.toContain("Sent by");
  });

  test("each parent's extras link is their own: one can't be turned into the other's (it shows the buyer's email)", () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "x".repeat(40));
    const [first, second] = [new URL(extrasUrl("TH-20261227-4444", "en")!), new URL(extrasUrl("TH-20261227-4444", "en", "second")!)];
    const [s1, s2] = [first, second].map((u) => u.searchParams.get("s")!);
    expect([first.searchParams.get("p"), second.searchParams.get("p")]).toEqual([null, "2"]);
    expect([verifyExtrasLink("TH-20261227-4444", s1), verifyExtrasLink("TH-20261227-4444", s2, "second")]).toEqual([true, true]);
    expect([verifyExtrasLink("TH-20261227-4444", s2), verifyExtrasLink("TH-20261227-4444", s1, "second")]).toEqual([false, false]);
    vi.unstubAllEnvs();
  });
});
