import { describe, expect, it } from "vitest";
import { cleanOrder, inOrder } from "@/lib/gallery/order";

// The finished photos' order, dragged on the family's card (owner, Dec 17).
const photos = ["A", "B", "C", "D"].map((id) => ({ id }));

describe("inOrder", () => {
  it("keeps OneDrive's order until the owner moves a photo", () => {
    expect(inOrder(photos, null).map((p) => p.id)).toEqual(["A", "B", "C", "D"]);
    expect(inOrder(photos, []).map((p) => p.id)).toEqual(["A", "B", "C", "D"]);
  });

  it("puts the photos in his order, and a photo exported later at the end", () => {
    expect(inOrder(photos, ["C", "A", "B"]).map((p) => p.id)).toEqual(["C", "A", "B", "D"]);
  });

  it("skips a photo that's no longer in Finished pictures", () => {
    expect(inOrder(photos, ["X", "D", "A"]).map((p) => p.id)).toEqual(["D", "A", "B", "C"]);
  });
});

describe("cleanOrder", () => {
  it("keeps only photos in Finished pictures, each once", () => {
    expect(cleanOrder(["B", "X", "A", "B"], photos)).toEqual(["B", "A"]);
  });
});
