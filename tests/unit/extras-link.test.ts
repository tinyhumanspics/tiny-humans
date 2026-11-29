import { describe, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { extrasOpenUntil } from "@/lib/photo-extras/server";
import { extrasLinkEmail } from "@/emails/ExtrasLink";

describe("the extras link from Leads (owner, Nov 28)", () => {
  const session = new Date("2026-11-10T15:00:00Z");
  test("the page is open N days after the last email that offered it; failed or other emails don't count", () => {
    expect(extrasOpenUntil(session, [], 14)).toBe("2026-11-24");
    const sneak = { kind: "after_session", status: "sent", sentAt: new Date("2026-11-11T15:00:00Z") };
    const link = { kind: "extras_link", status: "sent", sentAt: new Date("2026-12-01T15:00:00Z") };
    expect(extrasOpenUntil(session, [sneak], 14)).toBe("2026-11-25");
    expect(extrasOpenUntil(session, [sneak, link], 14)).toBe("2026-12-15");
    expect(extrasOpenUntil(session, [{ ...link, status: "failed" }, { kind: "payment_link", status: "sent", sentAt: new Date("2026-12-20T15:00:00Z") }], 14)).toBe("2026-11-24");
  });

  test("the email: the button to the family's page and the last open day, in their language", async () => {
    const mail = await extrasLinkEmail("Maria Morales", { themeId: "default", url: "https://example.com/extras?b=TH-1&s=x", openUntil: "2026-12-15", images: "inline" });
    expect(mail.subject).toBe("Add more photos from your session");
    expect(mail.text).toContain("Maria, want more photos?");
    expect(mail.text).toContain("Choose more photos: https://example.com/extras?b=TH-1&s=x");
    expect(mail.text).toContain("The page is open until Tuesday, December 15, 2026.");
    const es = await extrasLinkEmail("Maria Morales", { themeId: "default", url: "https://example.com/es/extras?b=TH-1&s=x", openUntil: "2026-12-15", images: "inline", locale: "es" });
    expect(es.subject).toBe("Agrega más fotos de tu sesión");
    expect(es.text).toContain("Elegir más fotos: https://example.com/es/extras?b=TH-1&s=x");
  });
});
