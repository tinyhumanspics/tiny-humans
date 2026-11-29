import { describe, expect, test } from "vitest";
import { termsUpdatedAt } from "@/config/legal";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

describe("Terms 'Last updated' date", () => {
  const written = "2026-10-07";
  test("follows the latest save of a setting the Terms quote", () => {
    expect(termsUpdatedAt(written, ["2026-10-08T15:00:00.000Z", "2026-10-24T14:30:00.000Z"])).toBe("2026-10-24T14:30:00.000Z");
    expect(termsUpdatedAt(written, [null, "2026-10-08T15:00:00.000Z"])).toBe("2026-10-08T15:00:00.000Z");
  });
  test("keeps the written date when nothing newer was saved", () => {
    expect(termsUpdatedAt(written, [null, undefined])).toBeNull();
    expect(termsUpdatedAt(written, ["2026-10-01T12:00:00.000Z"])).toBeNull();
    expect(termsUpdatedAt(written, ["not a date"])).toBeNull();
  });
  test("compares Miami days: a save the evening before (already the next day in UTC) keeps the written date", () => {
    expect(termsUpdatedAt("2026-11-29", ["2026-11-29T01:30:00.000Z"])).toBeNull();
    expect(termsUpdatedAt("2026-11-29", ["2026-11-29T15:00:00.000Z"])).toBeNull();
    expect(termsUpdatedAt("2026-11-29", ["2026-11-30T15:00:00.000Z"])).toBe("2026-11-30T15:00:00.000Z");
  });
});

// owner, Nov 29: both pages promise the release at the end of every session, and nothing posted without consent
describe("Terms and Privacy: the photo release promise", () => {
  const text = (m: typeof en) => ({
    terms: m.legal.terms.sections.find((x) => x.id === "showing")!.body.join(" "),
    privacy: m.legal.privacy.sections.find((x) => x.id === "photos")!.body.join(" "),
  });
  test("English", () => {
    for (const page of Object.values(text(en))) {
      expect(page).toContain("We never post or publish anything from your session without your consent");
      expect(page).toMatch(/At the end of (your|every) session/);
    }
  });
  test("Spanish", () => {
    for (const page of Object.values(text(es as typeof en))) {
      expect(page).toContain("Nunca publicamos nada de tu sesión sin tu consentimiento");
      expect(page).toMatch(/Al final de (tu|cada) sesión/);
    }
  });
});
