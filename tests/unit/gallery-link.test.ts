import { describe, expect, test } from "vitest";
import { linkToken, looksLikeToken, tokenHash } from "@/lib/gallery/link";

describe("the family link (brief 09, session 3)", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  test("the same gallery and link number give the same token; a new link (number + 1) gives another", () => {
    const one = linkToken("secret", id, 1);
    expect(one).toHaveLength(32);
    expect(looksLikeToken(one)).toBe(true);
    expect(linkToken("secret", id, 1)).toBe(one);
    expect(linkToken("secret", id, 2)).not.toBe(one);
    expect(linkToken("other", id, 1)).not.toBe(one);
    expect(linkToken("secret", "22222222-2222-4222-8222-222222222222", 1)).not.toBe(one);
  });

  test("only the hash is stored, and it isn't the token", () => {
    const t = linkToken("secret", id, 1);
    expect(tokenHash(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash(t)).not.toContain(t);
  });

  test("no secret, no link", () => {
    expect(() => linkToken("", id, 1)).toThrow();
  });

  test("anything else in /g/… is never looked up", () => {
    expect(looksLikeToken("short")).toBe(false);
    expect(looksLikeToken("../../etc/passwd-aaaaaaaaaaaaaaaaaaaa")).toBe(false);
    expect(looksLikeToken("a".repeat(33))).toBe(false);
  });
});
