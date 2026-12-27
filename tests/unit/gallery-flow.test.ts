import { describe, expect, test } from "vitest";
import { boughtItems, moreStep, rawStep } from "@/lib/gallery/flow";
import { lineSentAt } from "@/lib/photo-extras/math";
import type { AdminGalleryView } from "@/lib/gallery/types";
import type { ExtraLine, LeadExtrasOrder } from "@/lib/photo-extras/types";

// One Send button (owner, Dec 20): what they bought becomes its own step, and a send ticks it delivered.
const line = (kind: ExtraLine["kind"], quantity = 1): ExtraLine => ({ kind, quantity, unitCents: 1000, totalCents: 1000 * quantity, delivery: { amount: 48, unit: "hours" } });
const order = (paidAt: string, lines: ExtraLine[], deliveredAt: string | null = null): LeadExtrasOrder => ({ id: paidAt, lines, creditCents: 0, totalCents: 0, note: null, status: "paid", createdAt: paidAt, paidAt, deliveredAt });
const gallery = (over: Partial<AdminGalleryView> = {}, final: Partial<AdminGalleryView["final"]> = {}): AdminGalleryView => ({
  stage: "final",
  limit: { owner: null, bundle: 10, extras: 0, total: 10, full: false, fullBought: false },
  fullGallery: false,
  peekDownloads: false,
  finalDownloads: true,
  raw: { bought: false, readyAt: null },
  watermark: true,
  payFirst: true,
  finalWatermark: true,
  finalOnly: false,
  sneakPeekSentAt: "2026-12-11T15:00:00.000Z",
  picksSentAt: "2026-12-13T15:00:00.000Z",
  secondAsk: null,
  picks: Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, name: `DSC0${i}.ARW`, sent: true, extra: false })),
  picksFolder: null,
  final: { count: 10, webUrl: null, photos: [], coverId: null, note: null, notePreset: null, deliveredAt: "2026-12-18T15:00:00.000Z", closesAt: "2027-01-17T15:00:00.000Z", extrasReadyAt: null, pending: 0, ...final },
  video: null,
  link: { url: "", sms: "", withReview: null, raw: "", extras: "", reopen: { change: "", more: "", moreOne: "", pay: null } },
  roundFolders: true,
  cleanup: { at: null, can: false },
  rounds: [],
  balance: { dueCents: 0, paid: true },
  bwTerms: null,
  ...over,
});

describe("when something they bought went out (lineSentAt)", () => {
  const paid = new Date("2026-12-19T15:00:00Z");
  test("RAW files: with the RAW email after they paid", () => {
    expect(lineSentAt("unedited_files", paid, { rawAt: new Date("2026-12-20T15:00:00Z"), deliveredAt: null, extrasAt: null })?.toISOString()).toBe("2026-12-20T15:00:00.000Z");
    expect(lineSentAt("unedited_files", paid, { rawAt: new Date("2026-12-18T15:00:00Z"), deliveredAt: new Date("2026-12-21T15:00:00Z"), extrasAt: null })).toBeNull();
  });
  test("extra photos and the full gallery: with the delivery when bought before it, else with the extra photos send", () => {
    const sends = { rawAt: null, deliveredAt: new Date("2026-12-18T15:00:00Z"), extrasAt: null };
    expect(lineSentAt("extra_photos", new Date("2026-12-12T15:00:00Z"), sends)?.toISOString()).toBe("2026-12-18T15:00:00.000Z");
    expect(lineSentAt("extra_photos", paid, sends)).toBeNull();
    expect(lineSentAt("full_gallery", paid, { ...sends, extrasAt: new Date("2026-12-22T15:00:00Z") })?.toISOString()).toBe("2026-12-22T15:00:00.000Z");
  });
});

describe("the steps on their gallery screen", () => {
  test("RAW files bought after delivery: ready to send until sent; ticked by hand counts as sent", () => {
    const g = gallery({ raw: { bought: true, readyAt: null } });
    const items = boughtItems(g, [order("2026-12-19T15:00:00.000Z", [line("unedited_files")])]);
    expect(rawStep(g, items)).toEqual({ bought: true, boughtAt: "2026-12-19T15:00:00.000Z", sentAt: null, ready: true, wait: null });
    const sent = gallery({ raw: { bought: true, readyAt: "2026-12-20T15:00:00.000Z" } });
    expect(rawStep(sent, boughtItems(sent, [order("2026-12-19T15:00:00.000Z", [line("unedited_files")])]))?.sentAt).toBe("2026-12-20T15:00:00.000Z");
    expect(rawStep(g, boughtItems(g, [order("2026-12-19T15:00:00.000Z", [line("unedited_files")], "2026-12-19T18:00:00.000Z")]))?.ready).toBe(false);
  });

  test("RAW files before the sneak peek wait for their gallery to open; given free (downloads on) is a step too", () => {
    const g = gallery({ stage: "new", raw: { bought: true, readyAt: null } }, { deliveredAt: null, closesAt: null });
    expect(rawStep(g, boughtItems(g, [order("2026-12-09T15:00:00.000Z", [line("unedited_files")])]))).toMatchObject({ ready: false, wait: "Their gallery opens with the sneak peek." });
    expect(rawStep(gallery({ peekDownloads: true }), [])).toMatchObject({ bought: false, boughtAt: null, ready: true });
    expect(rawStep(gallery(), [])).toBeNull();
    // bought, with their order not loaded here: still a step
    expect(rawStep(gallery({ raw: { bought: true, readyAt: null } }), [])).toMatchObject({ bought: true, boughtAt: null, ready: true });
  });

  test("5 extra photos bought after delivery: they choose, then they're yours to edit, then sent", () => {
    const orders = [order("2026-12-19T15:00:00.000Z", [line("extra_photos", 5)])];
    const choosing = gallery({ limit: { owner: null, bundle: 10, extras: 5, total: 15, full: false, fullBought: false } });
    expect(moreStep(choosing, boughtItems(choosing, orders))).toEqual({ bought: 5, full: false, pending: 0, open: 5, state: "choose", sentAt: null });
    const chosen = gallery({ limit: choosing.limit, picks: [...choosing.picks, ...Array.from({ length: 5 }, (_, i) => ({ id: `x${i}`, name: `DSC1${i}.ARW`, sent: true, extra: true, late: true }))] }, { pending: 5 });
    expect(moreStep(chosen, boughtItems(chosen, orders))).toMatchObject({ state: "edit", pending: 5, open: 0 });
    const sent = gallery({ limit: chosen.limit, picks: chosen.picks }, { extrasReadyAt: "2026-12-22T15:00:00.000Z" });
    expect(moreStep(sent, boughtItems(sent, orders))).toMatchObject({ state: "done", sentAt: "2026-12-22T15:00:00.000Z" });
  });

  test("extra photos bought before delivery come with the gallery: no step after it", () => {
    const g = gallery();
    expect(moreStep(g, boughtItems(g, [order("2026-12-12T15:00:00.000Z", [line("extra_photos", 3)])]))).toBeNull();
    expect(boughtItems(g, [order("2026-12-12T15:00:00.000Z", [line("extra_photos", 3)])])[0].sentAt).toBe("2026-12-18T15:00:00.000Z");
  });

  test("the full gallery bought after delivery: every photo to edit, then sent", () => {
    const g = gallery({ limit: { owner: null, bundle: 10, extras: 0, total: 10, full: true, fullBought: true } });
    expect(moreStep(g, boughtItems(g, [order("2026-12-19T15:00:00.000Z", [line("full_gallery")])]))).toMatchObject({ full: true, state: "edit", open: 0 });
  });

  test("fewer picks than they could choose: after delivery they can choose the rest, until the gallery closes", () => {
    expect(moreStep(gallery({ picks: [] }), [])).toMatchObject({ state: "choose" });
    expect(moreStep(gallery({ stage: "closed", picks: [] }), [])).toBeNull();
  });

  test("before delivery, or nothing more: no extra photos step", () => {
    expect(moreStep(gallery({ stage: "editing" }, { deliveredAt: null }), [])).toBeNull();
    expect(moreStep(gallery(), [])).toBeNull();
  });
});
