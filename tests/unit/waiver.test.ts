import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { childNames, familyLabel, sessionDayLabel, waiverFacts } from "@/lib/waiver/facts";
import { choiceShort, otherChoices, photosConsentOf, placeAnswerOf, placesLine, placeUses, portfolioAnswerOf, portfolioQuestions, shareAnswerOf, usesSummary, waiverSnapshot, waiverWords, WAIVER_VERSION } from "@/lib/waiver/text";
import { decodeSignature, signSchema, SIGNATURE_MAX_BYTES } from "@/lib/waiver/validation";

/** A PNG header (signature + IHDR) of the given size, padded to `bytes`: enough for the server's checks. */
function png(width: number, height: number, bytes = 200): string {
  const buf = Buffer.alloc(bytes);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return `data:image/png;base64,${buf.toString("base64")}`;
}

const valid = {
  reference: "TH-20261103-4821",
  version: WAIVER_VERSION,
  language: "en",
  uses: { website: true, websiteFaceless: false, social: true, socialFaceless: false, ads: false, bts: false, btsFaceless: false, btsPhotos: false },
  firstNameOk: true,
  signerName: "Maria Morales",
  relationship: "parent",
  agree: true,
  signature: png(900, 300),
};

describe("photo waiver: the signature", () => {
  test("a small PNG of a sensible size is accepted", () => {
    expect(decodeSignature(png(900, 300))).toMatchObject({ width: 900, height: 300, bytes: 200 });
  });
  test("anything else is refused", () => {
    expect(decodeSignature(png(900, 300).replace("image/png", "image/jpeg"))).toBeNull();
    expect(decodeSignature("data:image/png;base64,iVBORw0K<script>")).toBeNull();
    expect(decodeSignature(`data:image/png;base64,${Buffer.from("GIF89a not a png at all, long enough to be checked").toString("base64")}`)).toBeNull();
    expect(decodeSignature(png(10, 10))).toBeNull();
    expect(decodeSignature(png(5000, 300))).toBeNull();
    expect(decodeSignature(png(900, 300, SIGNATURE_MAX_BYTES + 1))).toBeNull();
  });
});

describe("photo waiver: what Done sends", () => {
  test("a complete form passes", () => {
    expect(signSchema.safeParse(valid).success).toBe(true);
  });
  test("each missing piece is explained", () => {
    const issue = (over: object) => signSchema.safeParse({ ...valid, ...over }).error?.issues[0]?.message;
    expect(issue({ version: "old" })).toBe("This form was updated. Please close it and start again.");
    expect(issue({ agree: false })).toBe('Please tick "I agree".');
    expect(issue({ signerName: " M " })).toBe("Please write your full name.");
    expect(issue({ signature: png(10, 10) })).toBe("Please sign again.");
    expect(signSchema.safeParse({ ...valid, uses: { website: true } }).success).toBe(false);
    // a v4 answer (one portfolio question) is no longer what the form sends
    expect(signSchema.safeParse({ ...valid, uses: { ...valid.uses, portfolio: true } }).success).toBe(false);
    expect(signSchema.safeParse({ ...valid, notes: "anything else" }).success).toBe(false);
    expect(signSchema.safeParse({ ...valid, relationship: "aunt" }).success).toBe(false);
  });
});

describe("photo waiver: the portfolio, place by place (owner, Dec 16)", () => {
  const ok = (uses: object) => signSchema.safeParse({ ...valid, uses: { ...valid.uses, ...uses } }).success;
  test("each place: yes, yes without baby's face, or no; the website and Instagram can differ", () => {
    expect(ok(placeUses({ website: "yes", instagram: "no" }))).toBe(true);
    expect(ok(placeUses({ website: "no", instagram: "faceless" }))).toBe(true);
    expect(ok(placeUses({ website: "faceless", instagram: "yes" }))).toBe(true);
    expect(ok(placeUses({ website: "no", instagram: "no" }))).toBe(true);
    expect(ok({ website: true, websiteFaceless: true })).toBe(false);
    expect(ok({ social: true, socialFaceless: true })).toBe(false);
  });
  test("ads only with something they said Yes to", () => {
    expect(ok({ ads: true })).toBe(true);
    expect(ok({ ...placeUses({ website: "faceless", instagram: "no" }), ads: true })).toBe(true);
    expect(ok({ ...placeUses({ website: "no", instagram: "no" }), ads: true })).toBe(false);
  });
  test("it says Instagram is our portfolio too, and what each yes includes, in both languages; No is as plain as Yes", () => {
    for (const lang of ["en", "es"] as const) {
      const w = waiverWords(lang);
      expect(w.whereNote).toMatch(/Instagram/);
      expect(w.places.instagram.heading).toMatch(/portfolio|portafolio/);
      expect(w.places.website.yes.detail).toMatch(/tinyhumans\.photography/);
      for (const place of [/Instagram/, /Facebook/, /Stories/, /Reels/, /Adri (and|y) Alo/]) expect(w.places.instagram.yes.detail).toMatch(place);
      expect(w.places.website.yes.detail).not.toMatch(/Instagram/);
      for (const p of ["website", "instagram"] as const) expect(w.places[p].no.label).toMatch(/^No, /);
    }
  });
  test("a signed release's answer for each place (a v4 answer covered both)", () => {
    const v5 = { website: true, socialFaceless: true };
    expect(placeAnswerOf(v5, "website")).toBe("yes");
    expect(placeAnswerOf(v5, "instagram")).toBe("faceless");
    expect(placeAnswerOf({ bts: true }, "website")).toBe("no");
    expect(placeAnswerOf({ portfolio: true }, "instagram")).toBe("yes");
    expect(placeAnswerOf({ faceless: true }, "website")).toBe("faceless");
    expect(placesLine(v5)).toBe("Website: Yes · Instagram: Yes, NO FACE");
    expect(shareAnswerOf(v5)).toBe("portfolio");
    expect(shareAnswerOf({ socialFaceless: true })).toBe("faceless");
    expect(shareAnswerOf({ ads: true })).toBe("private");
    expect(portfolioAnswerOf({ faceless: true })).toBe("faceless");
  });
  test("a signed copy marks the answer they chose in each place; a v4 copy keeps its one question", () => {
    const ctx = { parentName: "Maria Morales", children: [{ name: "Sofia", age: "x" }], sessionDate: "2026-11-16" };
    const snap = waiverSnapshot("en", waiverFacts(ctx, "en"));
    const qs = portfolioQuestions(snap, placeUses({ website: "yes", instagram: "no" }));
    expect(qs.map((q) => q.heading)).toEqual(["On our website", "On Instagram, which we also use as our portfolio"]);
    expect(qs.map((q) => q.options.find((o) => o.chosen)?.key)).toEqual(["yes", "no"]);
    const v4 = { ...snap, places: undefined, portfolio: [{ key: "portfolio" as const, label: "Yes", detail: "" }, { key: "faceless" as const, label: "No face", detail: "" }, { key: "private" as const, label: "No", detail: "" }] };
    expect(portfolioQuestions(v4, { faceless: true }).map((q) => q.options.find((o) => o.chosen)?.key)).toEqual(["faceless"]);
  });
});

describe("photo waiver: behind-the-scenes videos, with or without faces (owner, Jan 1)", () => {
  const ctx = { parentName: "Maria Morales", children: [{ name: "Sofia", age: "x" }], sessionDate: "2026-11-16" };
  const snap = waiverSnapshot("en", waiverFacts(ctx, "en"));
  const videos = (uses: object, s: Parameters<typeof otherChoices>[0] = snap) => otherChoices(s, uses).find((c) => c.key === "bts")!;
  test("three answers, in both languages; only one of them can be sent", () => {
    for (const lang of ["en", "es"] as const) expect(waiverSnapshot(lang, waiverFacts(ctx, lang)).uses.map((u) => u.options?.map((o) => o.key) ?? null)).toEqual([null, ["yes", "faceless", "no"], null]);
    const ok = (uses: object) => signSchema.safeParse({ ...valid, uses: { ...valid.uses, ...uses } }).success;
    expect([ok({ bts: true }), ok({ btsFaceless: true }), ok({ bts: true, btsFaceless: true })]).toEqual([true, true, false]);
    // also for a family who keeps their photos private
    expect(ok({ ...placeUses({ website: "no", instagram: "no" }), btsFaceless: true })).toBe(true);
  });
  test("the signed copy has the answer they chose; the owner sees NO FACE", () => {
    expect([videos({ bts: true }), videos({ btsFaceless: true }), videos({})].map((c) => [c.on, c.answer])).toEqual([[true, "Yes, faces are OK"], [true, "Yes, but no faces"], [false, "No"]]);
    expect([choiceShort({ bts: true }, "bts"), choiceShort({ btsFaceless: true }, "bts"), choiceShort({}, "bts"), choiceShort({ btsFaceless: true }, "btsPhotos")]).toEqual(["Yes", "Yes, NO FACE", "No", "No"]);
    expect(usesSummary({ website: true, btsFaceless: true })).toBe("Website, BTS videos (NO FACE)");
    expect(photosConsentOf({ btsFaceless: true })).toBe(false);
  });
  test("a copy signed before Jan 1 keeps its plain Yes or No", () => {
    const v5 = { ...snap, uses: snap.uses.map(({ key, label }) => ({ key, label })) };
    expect([videos({ bts: true }, v5), videos({}, v5)].map((c) => [c.on, c.answer])).toEqual([[true, null], [false, null]]);
  });
  test("the fine print holds us to it: nobody's face", () => {
    for (const kind of ["baby", "family", "lifestyle"] as const) {
      expect(waiverWords("en", kind).fine).toContain("Tiny Humans only uses the ones where nobody's face can be seen.");
      expect(waiverWords("es", kind).fine).toContain("Tiny Humans solo usa los videos donde no se le vea la cara a nadie.");
      for (const lang of ["en", "es"] as const) expect(waiverWords(lang, kind).fine).toContain(`"${waiverWords(lang, kind).videos.faceless}"`);
    }
  });
});

describe("photo waiver: the words", () => {
  const ctx = { parentName: "Maria Morales", children: [{ name: "Sofia", age: "Newborn (1–2 weeks)" }], sessionDate: "2026-11-16" };

  test("the top line, in each language", () => {
    expect(waiverSnapshot("en", waiverFacts(ctx, "en")).facts).toBe("Your little one: Sofia · The Morales family · Mon, Nov 16");
    expect(familyLabel("Maria Morales", "es")).toBe("Familia Morales");
    expect(childNames([{ name: "Ava", age: "x" }, { name: "Mila", age: "x" }], "es")).toBe("Ava y Mila");
    expect(childNames([{ name: null, age: "x" }], "en")).toBeNull();
    expect(sessionDayLabel("2026-11-16", "es")).toMatch(/16/);
  });

  test("English and Spanish have the same parts; contact details are the studio's", () => {
    const en = waiverSnapshot("en", waiverFacts(ctx, "en"));
    const es = waiverSnapshot("es", waiverFacts(ctx, "es"));
    expect(Object.keys(es)).toEqual(Object.keys(en));
    expect(es.uses.map((u) => u.key)).toEqual(en.uses.map((u) => u.key));
    expect(en.uses.map((u) => u.key)).toEqual(["btsPhotos", "bts", "ads"]);
    expect(es.places.map((q) => [q.key, q.options.map((o) => o.key)])).toEqual([["website", ["yes", "faceless", "no"]], ["instagram", ["yes", "faceless", "no"]]]);
    expect(es.promises).toHaveLength(en.promises.length);
    expect(en.promises[2]).toContain("(786) 222-7194");
    expect(en.promises[2]).toContain("hello@tinyhumans.photography");
    expect(es.firstName?.label).toBe("Está bien usar el primer nombre de Sofia en los textos");
  });

  test("no baby name: no first-name question", () => {
    expect(waiverSnapshot("en", waiverFacts({ ...ctx, children: [{ name: null, age: "x" }] }, "en")).firstName).toBeNull();
  });

  test("the same booking always gives the same text (its fingerprint is stable)", () => {
    const a = JSON.stringify(waiverSnapshot("en", waiverFacts(ctx, "en")));
    const b = JSON.stringify(waiverSnapshot("en", waiverFacts(ctx, "en")));
    expect(a).toBe(b);
  });

  test("v6's wording is pinned (behind-the-scenes videos without faces): changing it needs a new WAIVER_VERSION", () => {
    // If this fails because the wording changed on purpose: bump WAIVER_VERSION in lib/waiver/text.ts, then update
    // the fingerprint here. Older signatures keep the text they were signed with either way.
    const words = JSON.stringify([waiverWords("en"), waiverWords("es")]);
    expect(WAIVER_VERSION).toBe("Photo and video release v6 (draft, Jan 2027)");
    expect(createHash("sha256").update(words).digest("hex").slice(0, 16)).toMatchInlineSnapshot(`"5fbbc7eb2bb6e625"`);
  });

  test("Photo use on the lead and the owner summary", () => {
    expect(photosConsentOf({ website: false, social: true })).toBe(true);
    expect(photosConsentOf({ ads: true, bts: true })).toBe(false);
    expect(photosConsentOf({ portfolio: true })).toBe(true);
    expect(photosConsentOf({ faceless: true })).toBe(true);
    expect(usesSummary({ portfolio: true, ads: true })).toBe("Portfolio (website, IG + FB), Ads");
    expect(usesSummary({ faceless: true })).toBe("Portfolio, NO FACE");
    expect(photosConsentOf({ websiteFaceless: true })).toBe(true);
    expect(photosConsentOf({ socialFaceless: true })).toBe(true);
    expect(usesSummary({ website: true, socialFaceless: true })).toBe("Website, IG + FB, NO FACE");
    expect(usesSummary({ website: true, ads: true })).toBe("Website, Ads");
    expect(usesSummary({})).toBe("None: keep photos private");
  });
});
