import { describe, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { offerAfterPriceChange } from "@/lib/pricing/server";
import { quickPricesSchema } from "@/lib/pricing/validation";

describe("Quick changes (owner, Nov 28): several bundles in one save", () => {
  test("a % offer stays the same % of the new price; a fixed offer stays while it's still lower; none stays none", () => {
    expect(offerAfterPriceChange(24900, 22400, 25900)).toBe(23300); // 10% off $249 ($224) → 10% off $259 ($233)
    expect(offerAfterPriceChange(24900, 20000, 25900)).toBe(20000); // a hand-set offer price stays
    expect(offerAfterPriceChange(24900, 20000, 19900)).toBeNull(); // no longer below the price: off
    expect(offerAfterPriceChange(24900, null, 25900)).toBeNull();
  });

  test("each row needs a bundle, a price and a session of at least 15 minutes", () => {
    expect(quickPricesSchema.safeParse({ bundles: [{ id: "little-moments", price: 259, durationMinutes: 90, photos: "12" }] }).success).toBe(true);
    expect(quickPricesSchema.safeParse({ bundles: [{ id: "little-moments", price: 259, durationMinutes: 10 }] }).success).toBe(false);
    expect(quickPricesSchema.safeParse({ bundles: [] }).success).toBe(false);
  });
});
