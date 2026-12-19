import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { hashPassword, passwordProblem, verifyPassword } = await import("@/lib/admin/password");

describe("owner-area passwords (owner, Dec 18)", () => {
  test("only the hash is kept, and only the same password matches it", async () => {
    const hash = await hashPassword("tiny-humans-2026");
    expect(hash).toMatch(/^scrypt\$131072\$8\$1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(hash).not.toContain("tiny-humans-2026");
    expect(await verifyPassword("tiny-humans-2026", hash)).toBe(true);
    expect(await verifyPassword("tiny-humans-2027", hash)).toBe(false);
    expect(await hashPassword("tiny-humans-2026")).not.toBe(hash);
  });
  test("anything that isn't one of our hashes never matches", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$1$2$3$4$5")).toBe(false);
    expect(await verifyPassword("x", "scrypt$a$8$1$c2FsdA$aGFzaA")).toBe(false);
  });
  test("at least 10 characters", () => {
    expect(passwordProblem("short")).toBe("At least 10 characters.");
    expect(passwordProblem("ten-chars!")).toBeNull();
    expect(passwordProblem("x".repeat(201))).toBe("200 characters at most.");
  });
});
