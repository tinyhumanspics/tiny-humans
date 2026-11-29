import { describe, expect, it } from "vitest";
import { formatTimeLabel } from "@/lib/booking/dates";
import { fill } from "@/lib/email/messages";
import { confirmText, helloText, slotWhen } from "@/lib/requests/texts";
import es from "@/messages/es.json";

/** Every string in a messages file, with its key. */
function strings(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (node && typeof node === "object") return Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}

// Spanish times end in a period ("10:00 a. m."); a sentence ending on one used to read "a. m.. Aquí…" (owner, Nov 29)
describe("Spanish times at the end of a sentence", () => {
  it("fill keeps one period when the value already ends in one", () => {
    expect(fill("a las {time}. Aquí tienes", { time: "10:00 a. m." })).toBe("a las 10:00 a. m. Aquí tienes");
    expect(fill("at {time}. See you", { time: "10:00 am" })).toBe("at 10:00 am. See you");
    expect(fill("Hi {name},", { name: "Ana" })).toBe("Hi Ana,");
    expect(fill("Hi {name}.", {})).toBe("Hi {name}.");
  });

  it("no Spanish message reads “m..” with a time or a day and time in it", () => {
    const time = formatTimeLabel("10:00", "es");
    const when = slotWhen("2026-12-12", "14:00", "es");
    expect(time).toBe("10:00 a. m.");
    const filled = strings(es).map(([key, text]) => [key, fill(text, { time, when, until: time, start: time, end: time })]);
    expect(filled.filter(([, text]) => /m\.\./.test(text))).toEqual([]);
  });

  it("the owner's texts to a family", () => {
    expect(helloText("Ana", slotWhen("2026-12-12", "10:00", "es"), "es")).toMatch(/10:00 a\. m\.$/);
    const text = confirmText({ name: "Ana", locale: "es", slot: { date: "2026-12-12", start: "10:00" }, depositCents: 5000, link: "https://example.com/pay" });
    expect(text).toContain("10:00 a. m. Aquí");
  });

  it("the Tiny Life reminder says “empieza mañana”, like the newborn one", () => {
    const intro = fill(es.emails.lifestyle.reminderIntro, { day: es.emails.reminder24.tomorrow, time: formatTimeLabel("10:00", "es") });
    expect(intro).toMatch(/^Tu sesión empieza mañana a las 10:00 a\. m\. Llegamos/);
  });
});
