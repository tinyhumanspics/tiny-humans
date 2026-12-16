import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { everyoneLine, waiverFacts } from "@/lib/waiver/facts";
import { FAMILY_WAIVER_VERSION, LIFESTYLE_WAIVER_VERSION, usesSummary, waiverKindOf, waiverSnapshot, waiverVersionFor, waiverWords, WAIVER_VERSION } from "@/lib/waiver/text";
import { signSchema } from "@/lib/waiver/validation";

/** Our Family Story's family photo release (owner, Nov 11). */
const ctx = { parentName: "Maria Morales", children: [{ name: "Sofia", age: "Newborn (0–2 weeks)" }], sessionDate: "2026-11-16", kind: "family" as const, family: [{ role: "dad" as const, name: "Carlos" }, { role: "brother" as const, name: "Leo" }, { role: "grandma" as const }] };

describe("family photo release", () => {
  test("its own title, version and fine print; the same choices and promises as the baby release", () => {
    const fam = waiverSnapshot("en", waiverFacts(ctx, "en"), "family");
    const baby = waiverSnapshot("en", waiverFacts(ctx, "en"));
    expect(fam.version).toBe(FAMILY_WAIVER_VERSION);
    expect(baby.version).toBe(WAIVER_VERSION);
    expect(fam.title).toBe("Family photo and video release");
    expect(fam.fine).toContain("For the other people in the photos, I confirm that each adult agreed to this release, and that each child's parent or legal guardian did too.");
    expect(fam.uses).toEqual(baby.uses);
    // the portfolio questions are the same; "no face" covers everyone's faces here, in each place
    for (const i of [0, 1]) {
      expect(fam.places[i].heading).toBe(baby.places[i].heading);
      expect(fam.places[i].options[0]).toEqual(baby.places[i].options[0]);
      expect(fam.places[i].options[2]).toEqual(baby.places[i].options[2]);
    }
    expect(baby.places.map((q) => q.options[1].label)).toEqual(["Yes, on your website, but without our baby's face", "Yes, on Instagram, but without our baby's face"]);
    expect(fam.places.map((q) => q.options[1].label)).toEqual(["Yes, on your website, but without our faces", "Yes, on Instagram, but without our faces"]);
    expect(fam.promises).toEqual(baby.promises);
    expect(Object.keys(fam)).toEqual(Object.keys(baby));
  });

  test("the top line lists everyone else in the photos; first names cover the family too", () => {
    const fam = waiverSnapshot("en", waiverFacts(ctx, "en"), "family");
    expect(fam.facts).toBe("Your little one: Sofia · Also in the photos: Carlos (Dad), Leo (Brother), Grandma · The Morales family · Mon, Nov 16");
    expect(fam.firstName?.label).toBe("OK to use first names in captions (Sofia, Carlos and Leo)");
    const es = waiverSnapshot("es", waiverFacts(ctx, "es"), "family");
    expect(es.title).toBe("Autorización de fotos y videos familiares");
    expect(es.facts).toContain("También en las fotos: Carlos (Papá), Leo (Hermano), Abuela");
    expect(es.firstName?.label).toBe("Está bien usar los primeros nombres en los textos (Sofia, Carlos y Leo)");
    // nobody listed and no names: no extra line, no first-name question
    const bare = waiverSnapshot("en", waiverFacts({ ...ctx, children: [{ name: null, age: "x" }], family: [] }, "en"), "family");
    expect(bare.facts).toBe("Your little one: — · The Morales family · Mon, Nov 16");
    expect(bare.firstName).toBeNull();
    expect(everyoneLine([], "en")).toBeNull();
  });

  test("the baby release is exactly as before (the family list never changes it)", () => {
    const baby = waiverSnapshot("en", waiverFacts({ ...ctx, kind: "baby" }, "en"));
    expect(baby.facts).toBe("Your little one: Sofia · The Morales family · Mon, Nov 16");
    expect(baby.firstName?.label).toBe("OK to use Sofia's first name in captions");
  });

  test("a stored version says which release it was; Done accepts either version", () => {
    expect(waiverKindOf(FAMILY_WAIVER_VERSION)).toBe("family");
    expect(waiverKindOf(WAIVER_VERSION)).toBe("baby");
    expect(waiverVersionFor("family")).toBe(FAMILY_WAIVER_VERSION);
    const sig = signSchema.shape.version;
    expect(sig.safeParse(FAMILY_WAIVER_VERSION).success).toBe(true);
    expect(sig.safeParse("old").success).toBe(false);
    // v1 signatures (before behind-the-scenes photos, Nov 28) keep their release kind; a v1 form can't be submitted now
    expect(waiverKindOf("Family photo and video release v1 (draft, Nov 2026)")).toBe("family");
    expect(waiverKindOf("Photo and video release v1 (draft, Nov 2026)")).toBe("baby");
    expect(sig.safeParse("Family photo and video release v1 (draft, Nov 2026)").success).toBe(false);
    // v2 signatures (tick boxes, until Nov 29) too
    expect(waiverKindOf("Family photo and video release v2 (draft, Nov 2026)")).toBe("family");
    expect(sig.safeParse("Family photo and video release v2 (draft, Nov 2026)").success).toBe(false);
    // v3 signatures (a Yes or No on each place, until Dec 13) too
    expect(waiverKindOf("Family photo and video release v3 (draft, Nov 2026)")).toBe("family");
    expect(sig.safeParse("Family photo and video release v3 (draft, Nov 2026)").success).toBe(false);
    // v4 signatures (one portfolio question, Dec 13–16) too
    expect(waiverKindOf("Family photo and video release v4 (draft, Dec 2026)")).toBe("family");
    expect(sig.safeParse("Family photo and video release v4 (draft, Dec 2026)").success).toBe(false);
  });

  test("v5's family wording is pinned (website and Instagram apart): changing it needs a new FAMILY_WAIVER_VERSION", () => {
    const words = JSON.stringify([waiverWords("en", "family"), waiverWords("es", "family")]);
    expect(FAMILY_WAIVER_VERSION).toBe("Family photo and video release v5 (draft, Dec 2026)");
    expect(createHash("sha256").update(words).digest("hex").slice(0, 16)).toMatchInlineSnapshot(`"875d285716c360c0"`);
  });
});

describe("the Tiny Life at Home release (owner, Nov 28): the family release plus the tiny movie", () => {
  const facts = { familyName: "The Morales family", babyNames: "Sofia", dateLabel: "Mon, Nov 16", everyone: "Maria (Mom)", firstNames: "Sofia and Maria" };
  test("its own title, version and fine print; it asks about the tiny movie, the baby and family releases never do", () => {
    const life = waiverSnapshot("en", facts, "lifestyle");
    expect(life.version).toBe(LIFESTYLE_WAIVER_VERSION);
    expect(life.title).toBe("Tiny Life at Home photo and video release");
    expect(life.fine).toContain("including our tiny movie of the day");
    expect(life.facts).toContain("Also in the photos: Maria (Mom)");
    expect(life.firstName?.label).toBe("OK to use first names in captions (Sofia and Maria)");
    expect(life.uses.map((u) => u.key)).toEqual(["btsPhotos", "bts", "film", "ads"]);
    // the movie has its own Yes or No, so the portfolio answers are about the photos
    expect(life.places[0].options[0].detail).toBe("Photos from your session in the portfolio on our website, tinyhumans.photography.");
    expect(life.places[1].options[0].detail).toContain("We ask about your tiny movie below.");
    expect(life.places[1].options[1].label).toBe("Yes, on Instagram, but without our faces");
    expect(life.uses.find((u) => u.key === "film")?.label).toBe("Your tiny movie, or short clips from it, on Tiny Humans Instagram and Facebook: posts, Stories and Reels");
    for (const kind of ["baby", "family"] as const) expect(waiverSnapshot("en", facts, kind).uses.some((u) => u.key === "film")).toBe(false);
    expect(waiverSnapshot("es", facts, "lifestyle").uses.find((u) => u.key === "film")?.label).toContain("Tu película corta");
  });

  test("a stored Tiny Life version stays Tiny Life; Done accepts it; the owner summary says Tiny movie", () => {
    expect(waiverKindOf(LIFESTYLE_WAIVER_VERSION)).toBe("lifestyle");
    expect(waiverVersionFor("lifestyle")).toBe(LIFESTYLE_WAIVER_VERSION);
    expect(signSchema.shape.version.safeParse(LIFESTYLE_WAIVER_VERSION).success).toBe(true);
    expect(usesSummary({ film: true, btsPhotos: true })).toBe("BTS photos, Tiny movie");
    // v1 (tick boxes, Nov 28–29) stays Tiny Life, but a v1 form can't be submitted now
    expect(waiverKindOf("Tiny Life at Home photo and video release v1 (draft, Nov 2026)")).toBe("lifestyle");
    expect(signSchema.shape.version.safeParse("Tiny Life at Home photo and video release v1 (draft, Nov 2026)").success).toBe(false);
  });

  test("v4's Tiny Life wording is pinned (website and Instagram apart): changing it needs a new LIFESTYLE_WAIVER_VERSION", () => {
    const words = JSON.stringify([waiverWords("en", "lifestyle"), waiverWords("es", "lifestyle")]);
    expect(LIFESTYLE_WAIVER_VERSION).toBe("Tiny Life at Home photo and video release v4 (draft, Dec 2026)");
    expect(waiverKindOf("Tiny Life at Home photo and video release v3 (draft, Dec 2026)")).toBe("lifestyle");
    expect(waiverKindOf("Tiny Life at Home photo and video release v2 (draft, Nov 2026)")).toBe("lifestyle");
    expect(createHash("sha256").update(words).digest("hex").slice(0, 16)).toMatchInlineSnapshot(`"2003dbc4ee7a97fa"`);
  });
});
