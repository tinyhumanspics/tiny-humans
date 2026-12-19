import { describe, expect, test } from "vitest";
import { REVIEW_PREVIEW_CHARS, reviewPreview, reviewsForPage, type PickedReview } from "@/lib/reviews/public";

describe("website review preview (\"Read more\")", () => {
  test("short reviews show whole", () => {
    expect(reviewPreview("We loved every minute. Alondra was so patient with our baby!")).toBeNull();
    // a few words over the limit are not worth a "Read more"
    expect(reviewPreview("a".repeat(REVIEW_PREVIEW_CHARS + 30))).toBeNull();
  });

  test("long reviews are cut after a whole word, with an ellipsis", () => {
    const body = `${"Such a calm and lovely session at home. ".repeat(12)}The end.`;
    const preview = reviewPreview(body);
    expect(preview).not.toBeNull();
    expect(preview!.endsWith("…")).toBe(true);
    expect(preview!.length).toBeLessThanOrEqual(REVIEW_PREVIEW_CHARS + 1);
    expect(body.startsWith(preview!.slice(0, -1))).toBe(true);
    // never ends mid-word or on punctuation before the ellipsis
    expect(preview).toMatch(/[A-Za-z]…$/);
  });

  test("Spanish punctuation is trimmed before the ellipsis", () => {
    const body = `${"¡Nos encantó la sesión, de verdad! ".repeat(10)}¿Volveremos? ¡Claro que sí!`;
    expect(reviewPreview(body)).toMatch(/[a-zá-úñ]…$/i);
  });

  test("one very long word is cut at the limit", () => {
    const preview = reviewPreview("x".repeat(REVIEW_PREVIEW_CHARS * 2));
    expect(preview).toBe(`${"x".repeat(REVIEW_PREVIEW_CHARS)}…`);
  });
});

describe("which review a page shows first (owner, Dec 19)", () => {
  // newest first, as the site loads them
  const review = (displayName: string, lang: "en" | "es", top: ("en" | "es")[] = []): PickedReview => ({ rating: 5, body: `${displayName} loved it.`, displayName, lang, top });
  const names = (list: { displayName: string }[]) => list.map((r) => r.displayName);

  test("until the owner chooses: the newest review in the page's language is on top, then that language, then the rest", () => {
    const picked = [review("Gabriela", "es"), review("Linda", "en"), review("Alyssa F.", "en")];
    expect(names(reviewsForPage(picked, "en"))).toEqual(["Linda", "Alyssa F.", "Gabriela"]);
    expect(names(reviewsForPage(picked, "es"))).toEqual(["Gabriela", "Linda", "Alyssa F."]);
  });

  test("the owner's pick for a language goes first on its pages only", () => {
    const picked = [review("Gabriela", "es"), review("Linda", "en"), review("Alyssa F.", "en", ["en"])];
    expect(names(reviewsForPage(picked, "en"))).toEqual(["Alyssa F.", "Linda", "Gabriela"]);
    expect(names(reviewsForPage(picked, "es"))).toEqual(["Gabriela", "Linda", "Alyssa F."]);
  });

  test("a review can top the other language's pages, and none in a language falls back to the newest", () => {
    expect(names(reviewsForPage([review("Linda", "en"), review("Gabriela", "es", ["en"])], "en"))).toEqual(["Gabriela", "Linda"]);
    expect(names(reviewsForPage([review("Linda", "en"), review("Alyssa F.", "en")], "es"))).toEqual(["Linda", "Alyssa F."]);
  });

  test("at most the website's number, and only what the website shows", () => {
    const many = Array.from({ length: 9 }, (_, i) => review(`Mom ${i}`, i % 2 ? "en" : "es"));
    const shown = reviewsForPage(many, "en", 6);
    expect(shown).toHaveLength(6);
    expect(shown[0]).toEqual({ rating: 5, body: "Mom 1 loved it.", displayName: "Mom 1", lang: "en" });
  });
});
