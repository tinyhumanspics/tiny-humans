import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { everyoneLine, waiverFacts } from "@/lib/waiver/facts";
import { FAMILY_WAIVER_VERSION, LIFESTYLE_WAIVER_VERSION, usesSummary, waiverKindOf, waiverSnapshot, waiverVersionFor, waiverWords, WAIVER_VERSION } from "@/lib/waiver/text";
import { signSchema } from "@/lib/waiver/validation";

/** Our Family Story's family photo release (owner, Nov 11). */
const ctx = { parentName: "Maria Morales", children: [{ name: "Sofia", age: "Newborn (1–2 weeks)" }], sessionDate: "2026-11-16", kind: "family" as const, family: [{ role: "dad" as const, name: "Carlos" }, { role: "brother" as const, name: "Leo" }, { role: "grandma" as const }] };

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
    // v5 signatures (behind-the-scenes videos yes or no, Dec 16 to Jan 1) too
    expect(waiverKindOf("Family photo and video release v5 (draft, Dec 2026)")).toBe("family");
    expect(sig.safeParse("Family photo and video release v5 (draft, Dec 2026)").success).toBe(false);
    expect(waiverKindOf("Tiny Life at Home photo and video release v5 (draft, Dec 2026)")).toBe("lifestyle");
  });

  test("v6's family wording is pinned (behind-the-scenes videos without faces): changing it needs a new FAMILY_WAIVER_VERSION", () => {
    const words = JSON.stringify([waiverWords("en", "family"), waiverWords("es", "family")]);
    expect(FAMILY_WAIVER_VERSION).toBe("Family photo and video release v6 (draft, Jan 2027)");
    expect(createHash("sha256").update(words).digest("hex").slice(0, 16)).toMatchInlineSnapshot(`"b4e49f11df24ab82"`);
  });
});

describe("the Tiny Life at Home release (owner, Nov 28): the family release with its own title; no tiny movie from v5 (Dec 20)", () => {
  const facts = { familyName: "The Morales family", babyNames: "Sofia", dateLabel: "Mon, Nov 16", everyone: "Maria (Mom)", firstNames: "Sofia and Maria" };
  test("its own title and version; the family release's choices and fine print; no tiny movie anywhere (Dec 20)", () => {
    for (const lang of ["en", "es"] as const) {
      const life = waiverSnapshot(lang, facts, "lifestyle");
      const fam = waiverSnapshot(lang, facts, "family");
      expect(life.version).toBe(LIFESTYLE_WAIVER_VERSION);
      expect(life.title).toBe(lang === "en" ? "Tiny Life at Home photo and video release" : "Autorización de fotos y videos de Tiny Life at Home");
      expect({ ...life, version: "", title: "", intro: "" }).toEqual({ ...fam, version: "", title: "", intro: "" });
      expect(JSON.stringify(life)).not.toMatch(/tiny movie|película/i);
    }
    const life = waiverSnapshot("en", facts, "lifestyle");
    expect(life.facts).toContain("Also in the photos: Maria (Mom)");
    expect(life.firstName?.label).toBe("OK to use first names in captions (Sofia and Maria)");
    expect(life.uses.map((u) => u.key)).toEqual(["btsPhotos", "bts", "ads"]);
    expect(life.places[1].options[0].detail).toContain("with photos and videos from your session");
    expect(life.places[1].options[1].label).toBe("Yes, on Instagram, but without our faces");
  });

  test("a stored Tiny Life version stays Tiny Life; Done accepts it; an old release's movie answer still reads Tiny movie", () => {
    expect(waiverKindOf(LIFESTYLE_WAIVER_VERSION)).toBe("lifestyle");
    expect(waiverVersionFor("lifestyle")).toBe(LIFESTYLE_WAIVER_VERSION);
    expect(signSchema.shape.version.safeParse(LIFESTYLE_WAIVER_VERSION).success).toBe(true);
    expect(usesSummary({ film: true, btsPhotos: true })).toBe("BTS photos, Tiny movie");
    // v1 (tick boxes, Nov 28–29) stays Tiny Life, but a v1 form can't be submitted now
    expect(waiverKindOf("Tiny Life at Home photo and video release v1 (draft, Nov 2026)")).toBe("lifestyle");
    expect(signSchema.shape.version.safeParse("Tiny Life at Home photo and video release v1 (draft, Nov 2026)").success).toBe(false);
  });

  test("v6's Tiny Life wording is pinned (behind-the-scenes videos without faces): changing it needs a new LIFESTYLE_WAIVER_VERSION", () => {
    const words = JSON.stringify([waiverWords("en", "lifestyle"), waiverWords("es", "lifestyle")]);
    expect(LIFESTYLE_WAIVER_VERSION).toBe("Tiny Life at Home photo and video release v6 (draft, Jan 2027)");
    expect(waiverKindOf("Tiny Life at Home photo and video release v4 (draft, Dec 2026)")).toBe("lifestyle");
    expect(waiverKindOf("Tiny Life at Home photo and video release v3 (draft, Dec 2026)")).toBe("lifestyle");
    expect(waiverKindOf("Tiny Life at Home photo and video release v2 (draft, Nov 2026)")).toBe("lifestyle");
    expect(createHash("sha256").update(words).digest("hex").slice(0, 16)).toMatchInlineSnapshot(`"2fb1cc06c46c06d4"`);
  });
});
