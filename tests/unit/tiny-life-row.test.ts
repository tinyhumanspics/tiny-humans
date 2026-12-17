import { describe, expect, test } from "vitest";
import { hasMovie, lifestyleLooks, photosLine } from "@/lib/pricing/looks";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

/** Owner, Dec 17: on /book, Tiny Life at Home says its candid photos and its movie, on phones too. */
const EN = ["Up to 2 hours", "Baby + parents + siblings", "No backdrops, no posing", "25 candid photos", "A 30–60 second tiny movie"];
const ES = ["Hasta 2 horas", "Bebé + papá, mamá y hermanos", "Sin fondos y sin poses", "25 fotos espontáneas", "Una película corta de 30 a 60 segundos"];

describe("Tiny Life at Home on /book", () => {
  test("its photo line and movie come from its /admin details", () => {
    expect(photosLine(EN, "25")).toBe("25 candid photos");
    expect(photosLine(EN, "30")).toBe("30 candid photos");
    expect(photosLine(ES, "25")).toBe("25 fotos espontáneas");
    expect(hasMovie(EN) && hasMovie(ES)).toBe(true);
    expect(hasMovie(["Up to 2 hours", "Baby only", "2 setups", "20 edited digital photos"])).toBe(false);
  });

  test("the row wording, EN and ES", () => {
    expect(en.bookingRequest.when.rowMovie.replace("{photos}", "25 candid photos")).toBe("25 candid photos + a tiny movie");
    expect(es.bookingRequest.when.rowMovie.replace("{photos}", "25 fotos espontáneas")).toBe("25 fotos espontáneas + una película corta");
  });

  test("the box: its description, then what the row doesn't say", () => {
    const looks = lifestyleLooks("Candid at home: baby, parents and siblings, just as you are, in your own home.", EN, ["Up to 2 hours", "Baby + parents + siblings"]);
    expect(looks?.items).toEqual([
      { name: "Candid at home", text: "baby, parents and siblings, just as you are, in your own home." },
      { name: null, text: "No backdrops, no posing" },
      { name: null, text: "25 candid photos" },
      { name: null, text: "A 30–60 second tiny movie" },
    ]);
    expect(lifestyleLooks("", [], [])).toBeNull();
    // the photo line follows the bundle's photo count, like the row (owner, Dec 17)
    expect(lifestyleLooks("", EN, [], "30")?.items.map((i) => i.text)).toContain("30 candid photos");
    expect(lifestyleLooks("", ES, [], "30")?.items.map((i) => i.text)).toContain("30 fotos espontáneas");
  });
});
