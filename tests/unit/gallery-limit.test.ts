import { describe, expect, test } from "vitest";
import { FALLBACK_PICKS, bundlePhotos, pickLimit, stillToChoose } from "@/lib/gallery/limit";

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
});
