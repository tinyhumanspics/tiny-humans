import { describe, expect, test, vi } from "vitest";
import { photosLabelOf } from "@/lib/booking/terms";
import type { Booking, BookingTerm } from "@/lib/db/schema";
import { FALLBACK_PICKS, bundlePhotos, canChoose, choseAgain, extraPicks, numberForMore, pendingExtras, pickLimit, stillToChoose } from "@/lib/gallery/limit";

vi.mock("server-only", () => ({}));

describe("how many photos a family can choose (owner, Dec 3)", () => {
  test("the bundle's photo count, the highest when it's a range", () => {
    expect(bundlePhotos("20")).toBe(20);
    expect(bundlePhotos("20–25")).toBe(25);
    expect(bundlePhotos(null)).toBeNull();
  });

  test("the owner's number wins over the bundle's; extra photos bought go on top", () => {
    expect(pickLimit({ ownerNumber: null, bundleLabel: "20", extrasBought: 0, fullBought: false })).toEqual({ base: 20, extras: 0, total: 20, full: false });
    expect(pickLimit({ ownerNumber: 25, bundleLabel: "20", extrasBought: 0, fullBought: false }).total).toBe(25);
    expect(pickLimit({ ownerNumber: 25, bundleLabel: "20", extrasBought: 6, fullBought: false })).toEqual({ base: 25, extras: 6, total: 31, full: false });
    expect(pickLimit({ ownerNumber: null, bundleLabel: null, extrasBought: 0, fullBought: false }).total).toBe(FALLBACK_PICKS);
  });

  test("extra photos bought after sending: how many more; the full gallery: nothing to choose", () => {
    const l = pickLimit({ ownerNumber: null, bundleLabel: "20", extrasBought: 6, fullBought: false });
    expect(stillToChoose(l, 20)).toBe(6);
    expect(stillToChoose(l, 26)).toBe(0);
    expect(stillToChoose(pickLimit({ ownerNumber: null, bundleLabel: "20", extrasBought: 0, fullBought: true }), 0)).toBe(0);
  });

  test("which picks are the extra photos they bought: the ones past their number, in the order chosen (owner, Dec 13)", () => {
    const limit = (ownerNumber: number | null, extrasBought: number, fullBought = false) => pickLimit({ ownerNumber, bundleLabel: "2", extrasBought, fullBought });
    const picks = ["a", "b", "c", "d"];
    expect(extraPicks(limit(null, 2), picks)).toEqual(["c", "d"]);
    expect(extraPicks(limit(null, 3), picks.slice(0, 3))).toEqual(["c"]);
    // the owner gave them one for free: only what's past his number was bought
    expect(extraPicks(limit(3, 2), picks)).toEqual(["d"]);
    expect(extraPicks(limit(null, 2), ["a"])).toEqual([]);
    // the owner lowered his number after they chose: still the last ones
    expect(extraPicks(limit(1, 2), picks)).toEqual(["c", "d"]);
    expect(extraPicks(limit(4, 0), picks)).toEqual([]);
    expect(extraPicks(limit(null, 2, true), picks)).toEqual([]);
  });

  test("the booking's own photo count: what was saved with it, else its bundle's photo line (Tiny Life says \"candid photos\")", () => {
    const booked = (...packageInclusions: string[]) => ({ packageInclusions }) as Booking;
    expect(photosLabelOf(booked("20 edited digital photos"), { photosLabel: "25" } as BookingTerm)).toBe("25");
    expect(photosLabelOf(booked("Up to 2 hours", "2 setups", "20 edited digital photos"))).toBe("20");
    expect(photosLabelOf(booked("Up to 2 hours", "No backdrops, no posing", "25 candid photos", "A 30–60 second tiny movie"))).toBe("25");
    expect(photosLabelOf(booked("Hasta 2 horas", "Sin fondos y sin poses", "25 fotos espontáneas"))).toBe("25");
    expect(photosLabelOf(booked("Up to 2 hours", "2 setups"))).toBeNull();
  });

  test("when they can choose: the sneak peek, or more photos after sending until those are sent too", () => {
    const limit = (ownerNumber: number | null, fullBought = false) => pickLimit({ ownerNumber, bundleLabel: "2", extrasBought: 0, fullBought });
    const sent = { sentAt: new Date("2026-12-13T12:00:00Z") };
    const fresh = { sentAt: null };
    const at = (stage: string, finalOnly = false) => ({ stage, finalOnly });
    expect(canChoose(at("peek"), limit(null), [fresh, fresh])).toBe(true);
    expect(canChoose(at("editing"), limit(null), [sent, sent])).toBe(false);
    // the owner types 3 after they sent 2: one more, still theirs to swap or send after a reload
    expect(canChoose(at("editing"), limit(3), [sent, sent])).toBe(true);
    expect(canChoose(at("editing"), limit(3), [sent, sent, fresh])).toBe(true);
    expect(canChoose(at("final"), limit(3), [sent, sent, sent])).toBe(false);
    expect(canChoose(at("peek"), limit(null, true), [])).toBe(false);
    expect(canChoose(at("final", true), limit(null), [])).toBe(false);
    expect(canChoose(at("closed"), limit(null), [])).toBe(false);
  });

  test("after delivery: extra picks sent since delivery (or the last \"extras ready\") are being edited", () => {
    const at = (d: string) => new Date(`2026-12-${d}T12:00:00Z`);
    const picks = [{ sentAt: at("01") }, { sentAt: at("01") }, { sentAt: at("10") }, { sentAt: at("12") }, { sentAt: null }];
    expect(pendingExtras(picks, { deliveredAt: at("05"), extrasReadyAt: null })).toBe(2);
    expect(pendingExtras(picks, { deliveredAt: at("05"), extrasReadyAt: at("11") })).toBe(1);
    expect(pendingExtras(picks, { deliveredAt: at("05"), extrasReadyAt: at("13") })).toBe(0);
    expect(pendingExtras([{ sentAt: null }], { deliveredAt: at("05"), extrasReadyAt: null })).toBe(0);
    // not delivered yet ("See what they see" in the admin): their normal picks aren't extras
    expect(pendingExtras(picks, { deliveredAt: null, extrasReadyAt: null })).toBe(0);
  });
});

describe("did they choose again after Reopen sneak peek (owner, Dec 14)", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 11, day, 15));
  test("only when every sent pick is newer than the first time they sent them", () => {
    expect(choseAgain(null, [])).toBe(false);
    expect(choseAgain(at(4), [])).toBe(false);
    expect(choseAgain(at(4), [at(4), at(4)])).toBe(false);
    // extras bought and sent later: the first ones keep their date
    expect(choseAgain(at(4), [at(4), at(4), at(9)])).toBe(false);
    expect(choseAgain(at(4), [at(14), at(14)])).toBe(true);
    expect(choseAgain(at(4), [at(14), at(14), at(16)])).toBe(true);
  });
});

describe("Reopen sneak peek after delivery: N more to choose (owner, Dec 18)", () => {
  test("the owner's number leaves exactly N to choose on top of what they sent", () => {
    const limit = pickLimit({ ownerNumber: null, bundleLabel: "25", extrasBought: 0, fullBought: false });
    const n = numberForMore(limit, 25, 2)!;
    expect(n).toBe(27);
    expect(stillToChoose(pickLimit({ ownerNumber: n, bundleLabel: "25", extrasBought: 0, fullBought: false }), 25)).toBe(2);
  });
  test("extras they bought stay on top", () => {
    const limit = pickLimit({ ownerNumber: null, bundleLabel: "20", extrasBought: 5, fullBought: false });
    const n = numberForMore(limit, 25, 3)!;
    expect(n).toBe(23);
    expect(stillToChoose(pickLimit({ ownerNumber: n, bundleLabel: "20", extrasBought: 5, fullBought: false }), 25)).toBe(3);
  });
  test("no number when it can't be one", () => {
    const limit = pickLimit({ ownerNumber: null, bundleLabel: "20", extrasBought: 10, fullBought: false });
    expect(numberForMore(limit, 2, 1)).toBeNull();
    expect(numberForMore(limit, 20, 0)).toBeNull();
    expect(numberForMore(limit, 600, 1)).toBeNull();
  });
});
