import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * The re-sign link (owner, Nov 29): families who signed an older release on the iPad sign the current
 * one from home; and the second ask (owner, Dec 13): asked again in their gallery, they sign from the same link. The
 * database is faked: a booking, its gallery and its active release; `batches` records what signing saves.
 */
const db = vi.hoisted(() => ({
  booking: null as Record<string, unknown> | null,
  active: null as Record<string, unknown> | null,
  gallery: null as Record<string, unknown> | null,
  batches: [] as { op: string; t: unknown; set?: Record<string, unknown>; values?: Record<string, unknown> }[][],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (importOriginal) => {
  const schema = await import("@/lib/db/schema");
  const rowsOf = (t: unknown) => (t === schema.bookings ? [db.booking] : t === schema.photoWaivers ? [db.active] : t === schema.galleries ? [db.gallery] : []).filter(Boolean);
  const fake = {
    select: () => ({ from: (t: unknown) => ({ where: () => Object.assign(Promise.resolve(rowsOf(t)), { limit: async () => rowsOf(t) }) }) }),
    update: (t: unknown) => ({ set: (set: Record<string, unknown>) => ({ where: () => ({ op: "update", t, set }) }) }),
    insert: (t: unknown) => ({
      values: (values: Record<string, unknown>) => ({ returning: () => ({ op: "insert", t, values }), onConflictDoUpdate: () => ({ op: "upsert", t, values }) }),
    }),
    batch: async (ops: (typeof db.batches)[number]) => {
      db.batches.push(ops);
      return [undefined, [{ id: "5d6e7f80-2222-4222-8333-944455556666", signedAt: new Date("2026-11-30T15:00:00Z") }], undefined];
    },
  };
  return { ...(await importOriginal<object>()), getDb: () => fake, isDatabaseConfigured: () => true, isUndefinedTable: () => false };
});
vi.mock("@/lib/booking/addons", () => ({ addonsFor: async () => new Map(), babiesFor: async () => new Map(), familyFor: async () => new Map() }));
vi.mock("@/lib/pricing/server", () => ({ getCatalog: async () => [] }));

import { photoWaivers } from "@/lib/db/schema";
import { bookingPayUrl, verifyWaiverResign, waiverCopyUrl, waiverResignUrl } from "@/lib/payments/link";
import { pixelAllowed, safeAnalyticsUrl } from "@/lib/tracking/safe-url";
import { resignStateOf, signFromLink } from "@/lib/waiver/server";
import { FAMILY_WAIVER_VERSION, isOutdatedRelease, LIFESTYLE_WAIVER_VERSION, WAIVER_VERSION } from "@/lib/waiver/text";
import type { SignInput } from "@/lib/waiver/validation";

const REF = "TH-20261128-RSGN";
const V2 = "Photo and video release v2 (draft, Nov 2026)";

function png(width: number, height: number, bytes = 200): string {
  const buf = Buffer.alloc(bytes);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return `data:image/png;base64,${buf.toString("base64")}`;
}

const input: SignInput = {
  reference: REF,
  version: WAIVER_VERSION,
  language: "es",
  uses: { website: true, websiteFaceless: false, social: true, socialFaceless: false, ads: false, bts: true, btsFaceless: false, btsPhotos: false },
  firstNameOk: true,
  signerName: "Familia Prueba",
  relationship: "parent",
  agree: true,
  signature: png(900, 300),
};

beforeEach(() => {
  vi.stubEnv("ADMIN_SESSION_SECRET", "test-secret-for-links");
  db.booking = { id: "b1", bookingReference: REF, status: "confirmed", parentName: "Familia Prueba", sessionDate: "2026-11-28", locale: "es", packageId: "lm", babyName: "Bebé", babyAge: "0–2 weeks", email: "test@example.com" };
  db.active = { id: "old-release", bookingId: "b1", status: "signed", version: V2 };
  db.batches = [];
});
afterEach(() => vi.unstubAllEnvs());

describe("the re-sign link (owner, Nov 29)", () => {
  test("signed for this booking with its own purpose: a wrong, another booking's or another link's signature doesn't open it", () => {
    const url = new URL(waiverResignUrl(REF)!);
    expect(url.pathname).toBe("/waiver/sign");
    expect(url.searchParams.get("b")).toBe(REF);
    const s = url.searchParams.get("s")!;
    expect(verifyWaiverResign(REF, s)).toBe(true);
    expect(verifyWaiverResign(REF, "A".repeat(22))).toBe(false);
    expect(verifyWaiverResign("TH-20261128-OTHR", s)).toBe(false);
    expect(verifyWaiverResign(REF, new URL(bookingPayUrl(REF)!).searchParams.get("s")!)).toBe(false);
  });

  test("a secret-token page: never the Pixel; analytics see no b or s", () => {
    const url = new URL(waiverResignUrl(REF)!);
    expect(pixelAllowed(url.pathname, url.search)).toBe(false);
    expect(safeAnalyticsUrl(url.toString())).toBe(`${url.origin}/waiver/sign`);
    expect(waiverCopyUrl("5d6e7f80-2222-4222-8333-944455556666")).not.toContain("/waiver/sign");
  });

  test("older releases are the ones signed before the wording last changed", () => {
    expect(isOutdatedRelease(V2)).toBe(true);
    expect(isOutdatedRelease("Photo and video release v3 (draft, Nov 2026)")).toBe(true);
    expect(isOutdatedRelease("Family photo and video release v2 (draft, Nov 2026)")).toBe(true);
    expect(isOutdatedRelease("Tiny Life at Home photo and video release v1 (draft, Nov 2026)")).toBe(true);
    for (const v of [WAIVER_VERSION, FAMILY_WAIVER_VERSION, LIFESTYLE_WAIVER_VERSION]) expect(isOutdatedRelease(v)).toBe(false);
  });

  test("open while the active release is older; then “already signed”; never for a cancelled booking or a taken-back release", () => {
    expect(resignStateOf("confirmed", V2, WAIVER_VERSION)).toBe("open");
    expect(resignStateOf("confirmed", WAIVER_VERSION, WAIVER_VERSION)).toBe("signed");
    expect(resignStateOf("cancelled", V2, WAIVER_VERSION)).toBe("invalid");
    expect(resignStateOf("confirmed", null, WAIVER_VERSION)).toBe("invalid");
    // asked again in their gallery (the second ask): the current release opens too, never a taken-back one
    expect(resignStateOf("confirmed", WAIVER_VERSION, WAIVER_VERSION, true)).toBe("open");
    expect(resignStateOf("confirmed", null, WAIVER_VERSION, true)).toBe("invalid");
    expect(resignStateOf("cancelled", WAIVER_VERSION, WAIVER_VERSION, true)).toBe("invalid");
  });

  test("signing from the link supersedes the old release, saves the current one and updates Photo use", async () => {
    const out = await signFromLink(input, "test-agent");
    expect(out).toEqual({ id: "5d6e7f80-2222-4222-8333-944455556666", signedAt: "2026-11-30T15:00:00.000Z" });
    const [supersede, insert, consent] = db.batches[0];
    expect(supersede).toMatchObject({ op: "update", t: photoWaivers, set: { status: "superseded" } });
    expect(insert).toMatchObject({ op: "insert", t: photoWaivers, values: { bookingReference: REF, version: WAIVER_VERSION, language: "es", signerName: "Familia Prueba" } });
    expect(consent).toMatchObject({ op: "upsert", values: { photos: true } });
  });

  test("already on the current release, or cancelled: nothing is saved", async () => {
    db.active = { ...db.active, version: WAIVER_VERSION };
    expect(await signFromLink(input, null)).toEqual({ state: "signed" });
    db.active = { ...db.active, version: V2 };
    db.booking = { ...db.booking, status: "cancelled" };
    expect(await signFromLink(input, null)).toEqual({ state: "invalid" });
    expect(db.batches).toEqual([]);
  });

  test("the second ask (owner, Dec 13): the current release, kept private before they sent their picks, can be signed again; a yes can't", async () => {
    db.gallery = { id: "g1", picksSentAt: new Date("2026-12-10T15:00:00Z"), portfolioDeclinedAt: null };
    db.active = { ...db.active, version: WAIVER_VERSION, status: "signed", signedAt: new Date("2026-12-08T15:00:00Z"), uses: { portfolio: true } };
    expect(await signFromLink(input, null)).toEqual({ state: "signed" });
    db.active = { ...db.active, uses: { bts: true } };
    expect(await signFromLink(input, null)).toMatchObject({ id: "5d6e7f80-2222-4222-8333-944455556666" });
    // "No, thanks", then they change their mind on the form that's still open
    db.gallery = { ...db.gallery, portfolioDeclinedAt: new Date("2026-12-10T15:01:00Z") };
    expect(await signFromLink(input, null)).toMatchObject({ id: "5d6e7f80-2222-4222-8333-944455556666" });
    // signed again (still private): not asked any more
    db.active = { ...db.active, signedAt: new Date("2026-12-10T16:00:00Z") };
    expect(await signFromLink(input, null)).toEqual({ state: "signed" });
  });
});
