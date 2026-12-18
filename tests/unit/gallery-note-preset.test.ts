import { describe, expect, test } from "vitest";
import { finalNotePreset } from "@/lib/gallery/note-preset";

/** Owner, Dec 17: the note on top of the finished gallery comes written, with the baby's name, in their language. */
describe("the written gallery note", () => {
  test("says the baby's name, the thank-you and the review ask, in English or Spanish", () => {
    const en = finalNotePreset("en", [{ name: "Mateo", age: "10 days" }], false);
    expect(en).toContain("It was such a pleasure photographing Mateo");
    expect(en).toContain("Here are your finished photos");
    expect(en).toContain("a short review right here would really help us reach more families");
    const es = finalNotePreset("es", [{ name: "Camila", age: "8 días" }], false);
    expect(es).toContain("¡Fue un placer fotografiar a Camila!");
    expect(es).toContain("Aquí tienes tus fotos finales");
    // "cuéntanos tu experiencia", not "reseña" (owner, Dec 17)
    expect(es).toContain("cuéntanos tu experiencia aquí mismo, nos ayudaría a llegar a más familias");
    expect(es).not.toContain("reseña");
    for (const note of [en, es]) {
      expect(note).not.toMatch(/[—{}]/);
      // short: families won't stop to read a long note (owner, Dec 17)
      expect(note.length).toBeLessThanOrEqual(250);
    }
  });

  test("twins get both names; no name says 'your little one'; after a review it thanks them instead of asking", () => {
    expect(finalNotePreset("en", [{ name: "Mia", age: "9 days" }, { name: "Leo", age: "9 days" }], false)).toContain("photographing Mia and Leo");
    expect(finalNotePreset("es", [{ name: "Mia", age: "9 días" }, { name: "Leo", age: "9 días" }], false)).toContain("fotografiar a Mia y Leo");
    expect(finalNotePreset("en", [{ age: "10 days" }], false)).toContain("photographing your little one");
    expect(finalNotePreset("es", [{ age: "10 días" }], false)).toContain("fotografiar a tu bebé");
    expect(finalNotePreset("en", [{ age: "9 days" }, { age: "9 days" }], false)).toContain("photographing your little ones");
    const thanks = finalNotePreset("en", [{ name: "Mateo", age: "10 days" }], true);
    expect(thanks).toContain("Thank you so much for your review");
    expect(thanks).not.toContain("short review");
    expect(finalNotePreset("es", [{ name: "Mateo", age: "10 días" }], true)).toContain("Mil gracias por contarnos tu experiencia");
  });
});
