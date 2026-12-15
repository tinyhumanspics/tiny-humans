import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { setupsOf } from "@/config/backdrops";
import { LOOKS, PROPS, offeredProps, propsAllowed } from "@/config/props";
import { propNames } from "@/lib/booking/backdrop-names";
import { propPicks } from "@/lib/booking/validation";
import { devBundles } from "@/lib/pricing/dev-bundles";
import { looksOf } from "@/lib/pricing/looks";
import { bringLists, TICK_KEY } from "@/lib/shoots/ticks";
import { eventBodyHtml, type BookingDetails } from "@/lib/booking/templates";
import { computeQuote } from "@/lib/pricing/engine";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

/**
 * Owner, Dec 15: Cozy Wrap (the signature pose) is every bundle's first look, and each look after it gets ONE prop the
 * family picks after booking: Little Nest (basket), Swing Time (swing) or Dreamland (tiny bed). Never several per look.
 */
describe("one prop per look after Cozy Wrap", () => {
  test("Little Moments none, Our Little Story one, Our Family Story two, Tiny Life at Home none", () => {
    const allowed = Object.fromEntries(devBundles.map((b) => [b.id, propsAllowed(setupsOf([b.setups, ...b.features]))]));
    expect(allowed).toEqual({ "little-moments": 0, "our-little-story": 1, "forever-little": 2, "tiny-life-at-home": 0 });
  });

  test("only the three props, each once (all three: the extra ones are extra looks)", () => {
    expect(PROPS).toEqual(["nest", "swing", "bed"]);
    expect(propPicks.parse(["swing"])).toEqual(["swing"]);
    expect(propPicks.safeParse(["swing", "swing"]).success).toBe(false);
    expect(propPicks.safeParse(["balloons"]).success).toBe(false);
    expect(propPicks.parse(["nest", "swing", "bed"])).toEqual(["nest", "swing", "bed"]);
    expect(offeredProps(["bed", "old", "nest"])).toEqual(["nest", "bed"]);
  });

  test("names: with what each is for the owner, the family's own words in Spanish", () => {
    expect(propNames(["bed", "nest"])).toBe("Little Nest (basket) and Dreamland (tiny bed)");
    expect(propNames(["swing"], { names: en.bookingFlow.details.props.names })).toBe("Swing Time");
    expect(propNames(["swing", "bed"], { names: es.bookingFlow.details.props.names }, "y")).toBe("Columpio Mágico y Dulces Sueños");
    expect(propNames([])).toBe("");
    // Cozy Wrap is named too: on Tiny Life at Home the owner adds it as a look (owner, Dec 15)
    for (const m of [en, es]) expect(Object.keys(m.bookingFlow.details.props.names)).toEqual([...LOOKS]);
    expect(propNames(["bed", "wrap"])).toBe("Cozy Wrap (swaddle) and Dreamland (tiny bed)");
  });

  test("the Outlook event says which props, or that they're not chosen yet; a one-look bundle has no Props line", () => {
    const details = (id: string, props?: string[]) => {
      const bundle = devBundles.find((b) => b.id === id)!;
      return {
        reference: "TH-20261215-0101", bundle, date: "2026-12-28", start: "10:00", end: "12:00",
        contact: { parentName: "Ana Rivera", email: "ana@example.com", phone: "+13055550142", babyAge: "Newborn (0–2 weeks)" },
        babies: [{ name: "Mia", age: "Newborn (0–2 weeks)" }], family: [],
        address: { street: "1500 Bay Rd", city: "Miami Beach", zip: "33139" }, pricing: computeQuote(bundle, "2026-12-15"), props,
      } as unknown as BookingDetails;
    };
    expect(eventBodyHtml(details("our-little-story", ["swing"]))).toContain("<b>Props</b></td><td>Swing Time (swing)</td>");
    expect(eventBodyHtml(details("forever-little"))).toContain("<b>Props</b></td><td>Not chosen yet</td>");
    expect(eventBodyHtml(details("little-moments"))).not.toContain("Props");
  });

  test("the day sheet lists each family's props with their backdrops, with keys the API accepts", () => {
    const booking = { backdrops: [{ id: "pink", name: "Pink", color: "#d88fa1" }], props: ["Swing Time (swing)"] };
    const lists = bringLists("2026-12-20", [{ key: "b-TH-20261215-0001", tabLabel: "Morales", booking, bringExtra: [] } as never], []);
    expect(lists.backdrops.map((l) => l.text)).toEqual(["Pink backdrop", "Swing Time (swing) prop"]);
    for (const l of lists.backdrops) expect(l.key).toMatch(TICK_KEY);
  });
});

describe("the bundles say it (owner, Dec 15)", () => {
  const sql = readFileSync("drizzle/0062_bundle_looks_props.sql", "utf8");
  const texts = [...sql.matchAll(/"description" = E'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\n/g, "\n"));

  test("migration 0061 only adds the column, empty for every booking so far", () => {
    const add = readFileSync("drizzle/0061_backdrop_props.sql", "utf8");
    expect(add).toMatch(/ADD COLUMN IF NOT EXISTS "props" jsonb DEFAULT '\[\]'::jsonb NOT NULL/);
    expect(add).not.toMatch(/^\s*(delete|drop|truncate|update)\b/im);
  });

  test("migration 0062 changes each bundle's looks only while they still say what they said on Dec 15; nothing removed", () => {
    expect(sql.match(/UPDATE "bundles" SET "description" = E'.*', "updated_at" = now\(\)\nWHERE "id" = '[a-z-]+' AND "description" = E'/g)).toHaveLength(3);
    expect(sql.match(/UPDATE "bundle_translations" SET "description" = E'.*', "updated_at" = now\(\)\nWHERE "bundle_id" = '[a-z-]+' AND "locale" = 'es' AND "description" = E'/g)).toHaveLength(3);
    expect(sql).not.toMatch(/^\s*(delete|drop|truncate|alter|insert)\b/im);
    expect(texts).toHaveLength(12);
  });

  test("every new text fits /admin → Pricing, names stay names, and the local bundles match", () => {
    const fresh = texts.filter((_, i) => i % 2 === 0);
    for (const t of fresh) {
      // /admin → Pricing takes up to 300 characters (lib/pricing/validation.ts)
      expect(t.length).toBeLessThanOrEqual(300);
      const looks = looksOf(t)!;
      expect(looks.title).toBeTruthy();
      expect(looks.items[0]).toMatchObject({ name: expect.stringMatching(/^(Cozy Wrap|Arropadito)$/) });
    }
    const english = fresh.filter((_, i) => i % 2 === 0);
    expect(devBundles.slice(0, 3).map((b) => b.description)).toEqual(english);
    expect(looksOf(english[1])!.items[1]).toEqual({ name: "Look 2, pick one prop", text: "Little Nest (basket), Swing Time (swing) or Dreamland (tiny bed)." });
    expect(looksOf(english[2])!.items.map((i) => i.name)).toEqual(["Cozy Wrap", "Looks 2 and 3, pick two props", "Family Hug"]);
  });
});
