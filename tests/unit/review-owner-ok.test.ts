import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ review: null as Record<string, unknown> | null, saved: [] as Record<string, unknown>[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db/client", () => ({
  isDatabaseConfigured: () => true,
  getDb: () => ({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => (h.review ? [h.review] : []) }) }) }),
    update: () => ({ set: (v: Record<string, unknown>) => ({ where: async () => void h.saved.push(v) }) }),
  }),
}));

import { setReviewApproved } from "@/lib/reviews/server";

describe("a review whose family left the OK box empty (owner, Dec 27)", () => {
  beforeEach(() => {
    h.review = { id: "r1", consentPublic: false, approved: false };
    h.saved = [];
  });

  test("it can't go on the website by itself", async () => {
    expect(await setReviewApproved("b1", true)).toBe(false);
    expect(h.saved).toEqual([]);
  });

  test("they told the owner it's OK: it goes on, and the day is kept", async () => {
    expect(await setReviewApproved("b1", true, true)).toBe(true);
    expect(h.saved).toEqual([expect.objectContaining({ approved: true, consentPublic: true, ownerOkAt: expect.any(Date) })]);
  });

  test("their own tick stays theirs, and taking a review off never adds an OK", async () => {
    expect(await setReviewApproved("b1", false, true)).toBe(true);
    h.review = { id: "r1", consentPublic: true, approved: false };
    expect(await setReviewApproved("b1", true, true)).toBe(true);
    for (const v of h.saved) {
      expect(v).not.toHaveProperty("consentPublic");
      expect(v).not.toHaveProperty("ownerOkAt");
    }
  });

  test("no review: nothing to put there", async () => {
    h.review = null;
    expect(await setReviewApproved("b1", true, true)).toBe(false);
  });
});
