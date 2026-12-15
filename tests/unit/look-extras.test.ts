import { describe, expect, test } from "vitest";
import { extraLooksOf, lookChoices, LOOKS, maxProps, PROPS } from "@/config/props";
import { addonCounts, checkFamilyProps, extraLookLine, extraPhotoLine, extrasIn, lookOfferOf, shiftPhotos, topupLines, topupOwedCents } from "@/lib/booking/extras-lines";
import type { AddonLine } from "@/lib/booking/extra-babies";
import { ADDON_KINDS } from "@/lib/booking/extra-babies";
import { devBundles } from "@/lib/pricing/dev-bundles";

/** Extra looks ($75 with 5 photos) and the photos the owner adds in Leads (owner, Dec 15). */
describe("extra looks and added photos", () => {
  const offer = { priceCents: 7500, photos: 5, max: 1 };

  test("an extra look is a look past the included ones; Little Moments gets none, Tiny Life any of the four", () => {
    expect(extraLooksOf(2, 1)).toBe(1);
    expect(extraLooksOf(3, 1)).toBe(2);
    expect(extraLooksOf(1, 1)).toBe(0);
    expect(maxProps(1, true)).toBe(3);
    expect(maxProps(2, false)).toBe(2);
    expect(maxProps(0, true)).toBe(0);
    const story = devBundles.find((b) => b.id === "our-little-story");
    // by setups: Our Little Story 2, Our Family Story 3, Little Moments 1, Tiny Life at Home 0
    expect(lookOfferOf(story, 2)).toEqual({ priceCents: 7500, photos: 5, max: 2 });
    expect(lookOfferOf(devBundles.find((b) => b.id === "forever-little"), 3)).toEqual({ priceCents: 7500, photos: 5, max: 1 });
    expect(lookOfferOf(devBundles.find((b) => b.id === "tiny-life-at-home"), 0)).toEqual({ priceCents: 7500, photos: 5, max: 4 });
    expect(lookOfferOf(story, 1)).toBeNull();
    expect(lookOfferOf({ extraLook: { active: false, price: 75, extraPhotos: 5 } }, 2)).toBeNull();
    expect(lookOfferOf({ extraLook: null }, 2)).toBeNull();
    expect(lookChoices(0)).toEqual(LOOKS);
    expect(LOOKS).toEqual(["wrap", "nest", "swing", "bed"]);
    expect(lookChoices(1)).toEqual([]);
    expect(lookChoices(2)).toEqual(PROPS);
    expect(lookChoices(3)).toEqual(PROPS);
  });

  test("lines on the pay link: each look $75 with 3 photos, photos at the gallery's price, no extra time", () => {
    expect(extraLookLine(2, 7500, 3)).toEqual({ kind: "extra_look", name: "Extra looks", quantity: 2, unitPriceCents: 7500, totalCents: 15000, extraMinutes: 0, extraPhotos: 6 });
    expect(extraLookLine(0, 7500, 3)).toBeNull();
    expect(extraPhotoLine(5, 1000)).toEqual({ kind: "extra_photo", name: "Extra photos", quantity: 5, unitPriceCents: 1000, totalCents: 5000, extraMinutes: 0, extraPhotos: 5 });
    expect(extraPhotoLine(1, 1000)?.name).toBe("Extra photo");
    expect(ADDON_KINDS).toContain("extra_look");
    expect(ADDON_KINDS).toContain("extra_photo");
    const look = extraLookLine(1, 7500, 3)!;
    expect(extrasIn([look])).toEqual({ look, photo: undefined });
  });

  test("the booking's photo count moves with them", () => {
    expect(shiftPhotos("20 edited digital photos", 3)).toBe("23 edited digital photos");
    expect(shiftPhotos("23 edited digital photos", -3)).toBe("20 edited digital photos");
    expect(shiftPhotos("8", 5)).toBe("13");
    expect(shiftPhotos("2", -5)).toBe("0");
    expect(shiftPhotos("", 3)).toBe("");
    expect(shiftPhotos(null, 3)).toBe("");
  });

  test("paid in full, then extras added: the link charges just what's still owed", () => {
    expect(topupOwedCents({ dueCents: 52500, paidCents: 45000, topupsPaidCents: 0 })).toBe(7500);
    expect(topupOwedCents({ dueCents: 52500, paidCents: 45000, topupsPaidCents: 7500 })).toBe(0);
    expect(topupOwedCents({ dueCents: 45000, paidCents: 45000, topupsPaidCents: 0 })).toBe(0);
    expect(topupOwedCents({ dueCents: 40000, paidCents: 45000, topupsPaidCents: 0 })).toBe(0);
  });

  test("families add extra looks only while offered; once paid they can swap theirs, not add or drop one", () => {
    expect(checkFamilyProps({ count: 2, saved: 1, included: 1, offer, paid: false })).toBeNull();
    expect(checkFamilyProps({ count: 3, saved: 1, included: 1, offer: { ...offer, max: 2 }, paid: false })).toBeNull();
    expect(checkFamilyProps({ count: 2, saved: 1, included: 1, offer: null, paid: false })).toBe("Pick up to 1.");
    expect(checkFamilyProps({ count: 2, saved: 2, included: 1, offer: null, paid: true })).toBeNull();
    expect(checkFamilyProps({ count: 1, saved: 2, included: 1, offer: null, paid: true })).toMatch(/already paid/);
    expect(checkFamilyProps({ count: 1, saved: 1, included: 1, offer: null, paid: true })).toBeNull();
  });

  test("extras added after a full payment: one line each on Stripe, or one line when it doesn't add up (owner, Dec 15)", () => {
    const look = (n: number) => extraLookLine(n, 7500, 5)!;
    const photo = (n: number) => extraPhotoLine(n, 1300)!;
    const twin: AddonLine = { kind: "extra_baby", name: "Extra baby", quantity: 1, unitPriceCents: 12500, totalCents: 12500, extraMinutes: 30, extraPhotos: 5 };
    const short = (lines: AddonLine[] | null) => lines?.map(({ kind, quantity, totalCents }) => ({ kind, quantity, totalCents })) ?? null;
    expect(addonCounts([look(1), photo(2)])).toEqual({ extra_look: 1, extra_photo: 2 });
    // paid with one extra look, then the owner adds a look and 2 photos
    expect(short(topupLines([look(2), photo(2)], { extra_look: 1 }, [], 10100))).toEqual([
      { kind: "extra_look", quantity: 1, totalCents: 7500 },
      { kind: "extra_photo", quantity: 2, totalCents: 2600 },
    ]);
    // that was paid too, then one more photo
    expect(short(topupLines([look(2), photo(3)], { extra_look: 1 }, [{ extra_look: 1, extra_photo: 2 }], 1300))).toEqual([{ kind: "extra_photo", quantity: 1, totalCents: 1300 }]);
    // nothing added when they paid
    expect(short(topupLines([photo(3)], {}, [], 3900))).toEqual([{ kind: "extra_photo", quantity: 3, totalCents: 3900 }]);
    // a payment from before the add-ons were kept: it covered the twins, not the extras added in Leads
    expect(short(topupLines([twin, look(1)], null, [], 7500))).toEqual([{ kind: "extra_look", quantity: 1, totalCents: 7500 }]);
    // doesn't add up, or an earlier extras page isn't known: one line
    expect(topupLines([look(2)], { extra_look: 1 }, [], 5000)).toBeNull();
    expect(topupLines([look(2)], { extra_look: 1 }, [null], 7500)).toBeNull();
    expect(topupLines([look(1)], { extra_look: 1 }, [], 0)).toBeNull();
  });
});
