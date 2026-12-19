import { describe, expect, test } from "vitest";
import { isPersonCookie, personMayUse } from "@/lib/admin/families-only";

describe("people the owner adds: Families only (owner, Dec 18)", () => {
  test("Requests, Leads with each family's gallery, and Shoots", () => {
    for (const path of ["/api/admin/leads", "/api/admin/leads/reschedule", "/api/admin/requests", "/api/admin/booking/slots", "/api/admin/due-dates", "/api/admin/client-gallery", "/api/admin/client-gallery/downloads", "/api/admin/client-gallery/photo/P1", "/api/admin/galleries", "/api/admin/waiver/abc", "/api/admin/todos/calendar", "/api/admin/shoots/day/2026-12-20"]) {
      expect(personMayUse(path, "POST"), path).toBe(true);
    }
  });
  test("not the dashboard, To do, Booking, Website, People or the owner's sign-in settings", () => {
    for (const path of ["/api/admin/dashboard", "/api/admin/todos", "/api/admin/pricing", "/api/admin/pricing/bundles", "/api/admin/availability", "/api/admin/quote", "/api/admin/booking-links", "/api/admin/photos", "/api/admin/spanish", "/api/admin/travel", "/api/admin/deposit", "/api/admin/photo-extras", "/api/admin/people", "/api/admin/passkeys", "/api/admin/passkeys/register", "/api/admin/session/others", "/api/admin/client-gallery/test", "/api/admin/leadsx"]) {
      expect(personMayUse(path, "GET"), path).toBe(false);
    }
  });
  test("the site's settings and the client gallery switch: read only", () => {
    expect(personMayUse("/api/admin/settings", "GET")).toBe(true);
    expect(personMayUse("/api/admin/settings", "PUT")).toBe(false);
    expect(personMayUse("/api/admin/client-gallery/settings", "GET")).toBe(true);
    expect(personMayUse("/api/admin/client-gallery/settings", "PUT")).toBe(false);
  });
  test("signing in and out works for everyone", () => {
    for (const path of ["/api/admin/session", "/api/admin/logout", "/api/admin/login", "/api/admin/passkeys/available", "/api/admin/passkeys/login/options", "/api/admin/people/join"]) {
      expect(personMayUse(path, "POST"), path).toBe(true);
    }
  });
  test("whose cookie it is", () => {
    expect(isPersonCookie("1.0.0b9f6c1e-7a2d-4c3b-9e8f-112233445566.sig")).toBe(true);
    expect(isPersonCookie("1.0.sig")).toBe(false);
    expect(isPersonCookie(undefined)).toBe(false);
  });
});
