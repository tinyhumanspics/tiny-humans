import { beforeAll, describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

beforeAll(() => {
  process.env.GALLERY_SESSION_SECRET = "unit-test-gallery-secret-0123456789abcdef";
});

describe("gallery sign-in session (brief 09)", () => {
  test("the email hash ignores case and spaces", async () => {
    const { emailHashOf } = await import("@/lib/gallery/auth");
    expect(emailHashOf(" Maria@Example.com ")).toBe(emailHashOf("maria@example.com"));
    expect(emailHashOf("maria@example.com")).toMatch(/^[0-9a-f]{64}$/);
  });

  test("a signed session lasts 30 days; changed or expired ones don't work", async () => {
    const { emailHashOf, readSession, sessionValue } = await import("@/lib/gallery/auth");
    const hash = emailHashOf("maria@example.com");
    const now = Date.UTC(2026, 11, 3);
    const v = sessionValue(hash, now);
    expect(readSession(v, now + 29 * 86_400_000)).toBe(hash);
    expect(readSession(v, now + 31 * 86_400_000)).toBeNull();
    const other = emailHashOf("someone@example.com");
    expect(readSession(v.replace(hash, other), now)).toBeNull();
    expect(readSession(`${v}x`, now)).toBeNull();
    expect(readSession(undefined, now)).toBeNull();
  });

  test("no secret, no sessions", async () => {
    const { emailHashOf, readSession, sessionValue } = await import("@/lib/gallery/auth");
    const v = sessionValue(emailHashOf("maria@example.com"));
    process.env.GALLERY_SESSION_SECRET = "";
    expect(readSession(v)).toBeNull();
    process.env.GALLERY_SESSION_SECRET = "unit-test-gallery-secret-0123456789abcdef";
  });
});
