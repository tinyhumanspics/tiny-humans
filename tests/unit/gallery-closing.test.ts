import { describe, expect, test, vi } from "vitest";
import { MORE_DAYS, OPEN_DAYS, closesAtAfterMore, closesAtFor, isClosed, remindFrom } from "@/lib/gallery/closing";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

vi.mock("server-only", () => ({}));

describe("closing a delivered gallery (brief 09, session 4)", () => {
  const delivered = new Date("2026-12-04T18:00:00Z");
  const closesAt = closesAtFor(delivered);

  test("open 30 days from the first delivery (owner, Dec 19; was 90); the reminder is due from 7 days before", () => {
    expect(OPEN_DAYS).toBe(30);
    expect(closesAt.toISOString()).toBe("2027-01-03T18:00:00.000Z");
    // the daily check sends it when closes_at <= now + 7 days
    expect(remindFrom(new Date("2026-12-27T18:00:00Z")).getTime()).toBe(closesAt.getTime());
    expect(remindFrom(new Date("2026-12-27T17:59:00Z")).getTime()).toBeLessThan(closesAt.getTime());
  });

  test("closed from day 30 even before the daily check marks it; never before delivery", () => {
    expect(isClosed({ stage: "final", closesAt }, new Date("2027-01-03T17:59:59Z"))).toBe(false);
    expect(isClosed({ stage: "final", closesAt }, new Date("2027-01-03T18:00:00Z"))).toBe(true);
    expect(isClosed({ stage: "closed", closesAt }, delivered)).toBe(true);
    expect(isClosed({ stage: "editing", closesAt: null }, new Date("2030-01-01T00:00:00Z"))).toBe(false);
    expect(isClosed({ stage: "final", closesAt: null })).toBe(false);
  });
});

describe("Open 30 more days (owner, Dec 4)", () => {
  const now = new Date("2027-03-10T15:00:00.000Z");
  test("a closed gallery opens for 30 days from today", () => {
    expect(MORE_DAYS).toBe(30);
    expect(closesAtAfterMore(new Date("2027-03-04T18:00:00.000Z"), now).toISOString()).toBe("2027-04-09T15:00:00.000Z");
  });
  test("an open gallery gets 30 more days on top of its closing date", () => {
    expect(closesAtAfterMore(new Date("2027-03-20T18:00:00.000Z"), now).toISOString()).toBe("2027-04-19T18:00:00.000Z");
  });
  test("pressed twice, it adds 30 more each time; never closed again before today", () => {
    const once = closesAtAfterMore(new Date("2027-03-04T18:00:00.000Z"), now);
    expect(closesAtAfterMore(once, now).toISOString()).toBe("2027-05-09T15:00:00.000Z");
    expect(isClosed({ stage: "final", closesAt: once }, now)).toBe(false);
  });
});

describe("the Terms promise (owner-approved, Dec 3)", () => {
  test("Terms → Your photos carries the gallery's happiness promise, word for word, in both languages", () => {
    for (const m of [en, es as typeof en]) {
      const photos = m.legal.terms.sections.find((x) => x.id === "photos")!.body;
      expect(photos).toContain(m.gallery.promise);
    }
    expect(en.gallery.promise).toBe("Not in love with an edit? Tell us within 7 days of delivery and we'll re-edit it for free.");
  });
});

describe("the review card's link (owner OK, Dec 4)", () => {
  test("signed for its own purpose: it opens only that booking's review form, and no pay link opens it", async () => {
    process.env.ADMIN_SESSION_SECRET = "test-secret-for-links";
    const { bookingPayUrl, reviewLinkPath, verifyReviewLink } = await import("@/lib/payments/link");
    const path = reviewLinkPath("TH-20261203-5925")!;
    expect(path).toMatch(/^\/review\?b=TH-20261203-5925&s=[A-Za-z0-9_-]{22}$/);
    expect(reviewLinkPath("TH-20261203-5925", "es")).toMatch(/^\/es\/review\?b=/);
    const s = new URLSearchParams(path.split("?")[1]).get("s")!;
    expect(verifyReviewLink("TH-20261203-5925", s)).toBe(true);
    expect(verifyReviewLink("TH-20261203-5926", s)).toBe(false);
    const payS = new URL(bookingPayUrl("TH-20261203-5925")!).searchParams.get("s")!;
    expect(verifyReviewLink("TH-20261203-5925", payS)).toBe(false);
  });
});
