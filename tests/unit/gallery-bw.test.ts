import { describe, expect, test } from "vitest";
import { bwPhotoLine, topupLines } from "@/lib/booking/extras-lines";
import { bwCharge, finishedFor } from "@/lib/gallery/limit";
import { bwName } from "@/lib/gallery/names";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

describe("black and white picks (owner, Dec 20): the first ones free, then a price each", () => {
  const terms = { free: 3, priceCents: 500 };

  test("1 free (owner, Dec 26): the second one is $5", () => {
    expect([1, 2, 3].map((n) => bwCharge(n, { free: 1, priceCents: 500 }).cents)).toEqual([0, 500, 1000]);
  });

  test("up to the free ones adds nothing; each one after adds its price", () => {
    expect(bwCharge(0, terms)).toEqual({ extra: 0, cents: 0 });
    expect(bwCharge(3, terms)).toEqual({ extra: 0, cents: 0 });
    expect(bwCharge(4, terms)).toEqual({ extra: 1, cents: 500 });
    expect(bwCharge(7, terms)).toEqual({ extra: 4, cents: 2000 });
    expect(bwCharge(2, { free: 0, priceCents: 500 })).toEqual({ extra: 2, cents: 1000 });
  });

  test("the balance line: none at 0, its own kind and name, no extra photos or time", () => {
    expect(bwPhotoLine(0, 500)).toBeNull();
    expect(bwPhotoLine(1, 500)).toEqual({ kind: "bw_photo", name: "Black and white photo", quantity: 1, unitPriceCents: 500, totalCents: 500, extraMinutes: 0, extraPhotos: 0 });
    expect(bwPhotoLine(2, 500)?.name).toBe("Black and white photos");
  });

  test("paid in full before they sent their picks: the extras page charges only the black and white ones", () => {
    const line = bwPhotoLine(2, 500)!;
    expect(topupLines([line], null, [], 1000)).toEqual([line]);
  });

  test("each one is two finished photos, in color and in black and white (owner, Dec 27)", () => {
    expect(finishedFor([{ bw: false }, { bw: true }, {}])).toBe(4);
    expect(finishedFor([])).toBe(0);
  });

  test("its copy in Their picks says B&W in the name", () => {
    expect(bwName("DSC01234.ARW")).toBe("DSC01234 B&W.ARW");
    expect(bwName("Family - DSC01234.jpg")).toBe("Family - DSC01234 B&W.jpg");
    expect(bwName("no ending")).toBe("no ending B&W");
  });

  test("English and Spanish say the same, with no dashes", () => {
    const keys = ["bw", "bwLabel", "bwBig", "bwHint", "bwCount", "bwCountOver", "bwCountOverPay", "bwAskH", "bwAskP", "bwAskPPay", "bwAskYes", "bwAskNo", "cfBw", "cfBwPay", "cfYesPay", "wantMore", "bwHintOne", "bwAskHOne", "bwAskPOne", "bwAskPPayOne"] as const;
    for (const k of keys) {
      for (const m of [en.gallery, es.gallery]) {
        expect(m[k]).toBeTruthy();
        expect(m[k]).not.toMatch(/[—–]/);
      }
      expect(es.gallery[k].match(/\{\w+\}/g)?.sort()).toEqual(en.gallery[k].match(/\{\w+\}/g)?.sort());
    }
    expect(es.deposit.stripe.bwPhotos).toBe("Fotos en blanco y negro × {count}");
  });
});
