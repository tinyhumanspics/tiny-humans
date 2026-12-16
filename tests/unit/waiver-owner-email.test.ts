import { beforeEach, describe, expect, test, vi } from "vitest";

/** "They said yes to the portfolio" to the owner (owner, Dec 13), next to the parent's copy. Database and Resend faked. */
const fake = vi.hoisted(() => ({ release: {} as Record<string, unknown>, sent: [] as { to: string | string[]; subject: string; text: string; replyTo?: string }[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", async (importOriginal) => {
  const schema = await import("@/lib/db/schema");
  const rowsOf = (t: unknown) => (t === schema.bookings ? [{ bookingReference: "TH-1", email: "ana@example.com" }] : t === schema.photoWaivers ? [fake.release] : []);
  return { ...(await importOriginal<object>()), getDb: () => ({ select: () => ({ from: (t: unknown) => ({ where: () => ({ limit: async () => rowsOf(t) }) }) }) }), isDatabaseConfigured: () => true, isUndefinedTable: () => false };
});
vi.mock("@/lib/settings/server", () => ({ getSiteSettings: async () => ({ themeId: "default" }) }));
vi.mock("@/lib/email/resend", () => ({ emailConfig: () => ({ notify: "owner@example.com", internalFrom: "Site <site@example.com>" }), sendEmail: async (m: (typeof fake.sent)[number]) => void fake.sent.push(m) }));

import { internalPortfolioYesEmail } from "@/emails/Internal";
import { waiverFacts } from "@/lib/waiver/facts";
import { sendWaiverEmails } from "@/lib/waiver/server";
import { waiverSnapshot, WAIVER_USES, WAIVER_VERSION, type WaiverUse, type WaiverUses } from "@/lib/waiver/text";

const uses = (...yes: WaiverUse[]) => Object.fromEntries(WAIVER_USES.map((k) => [k, yes.includes(k)])) as WaiverUses;
const children = [{ name: "Luna", age: "Newborn (0–2 weeks)" }];
const base = { reference: "TH-1", parentName: "Ana Prueba", babyNames: "Luna", kind: "baby" as const, firstNameOk: true, signedAt: new Date("2026-12-13T20:14:00Z"), releaseUrl: "https://example.com/admin/waiver/signed/w1", leadUrl: "https://example.com/admin/leads?lead=TH-1" };

describe("the owner's email when a family says yes", () => {
  test("what they allow and what they don't, with the signed release and their card", async () => {
    const mail = await internalPortfolioYesEmail({ ...base, uses: uses("website", "social", "btsPhotos") });
    expect(mail.subject).toBe("They said yes to the portfolio: Ana Prueba (Baby Luna)");
    expect(mail.text).toContain("you can add Baby Luna's photos to the website and Instagram.");
    expect(mail.text).toContain("Website: Yes\nInstagram and Facebook: Yes\n");
    expect(mail.text).toContain("Behind-the-scenes photos: Yes\nBehind-the-scenes videos: No\nAds: No\nFirst name in captions: Yes");
    expect(mail.text).toContain("See the signed release: https://example.com/admin/waiver/signed/w1");
    // the tiny movie is asked only on the Tiny Life at Home release
    expect(mail.text).not.toContain("tiny movie");
    expect((await internalPortfolioYesEmail({ ...base, kind: "lifestyle", uses: uses("website", "film") })).text).toContain("Their tiny movie: Yes");
  });

  test("one place only (owner, Dec 16): the subject and the first line say which", async () => {
    const web = await internalPortfolioYesEmail({ ...base, uses: uses("website") });
    expect(web.subject).toBe("They said yes to the portfolio (the website only): Ana Prueba (Baby Luna)");
    expect(web.text).toContain("Website: Yes\nInstagram and Facebook: No\n");
    const ig = await internalPortfolioYesEmail({ ...base, uses: uses("social") });
    expect(ig.subject).toBe("They said yes to the portfolio (Instagram only): Ana Prueba (Baby Luna)");
  });

  test("a v4 release (one portfolio question, Dec 13–16) still reads right", async () => {
    expect((await internalPortfolioYesEmail({ ...base, uses: uses("portfolio") })).text).toContain("Website: Yes\nInstagram and Facebook: Yes\n");
  });

  test("without faces: it says so in the subject, the first line and that place's line", async () => {
    const mail = await internalPortfolioYesEmail({ ...base, uses: uses("websiteFaceless", "socialFaceless") });
    expect(mail.subject).toBe("They said yes to the portfolio, without faces: Ana Prueba (Baby Luna)");
    expect(mail.text.match(/only photos where baby's face can't be seen/g)).toHaveLength(3);
    const mixed = await internalPortfolioYesEmail({ ...base, uses: uses("website", "socialFaceless") });
    expect(mixed.text).toContain("Website: Yes\nInstagram and Facebook: Yes, only photos where baby's face can't be seen\n");
    expect((await internalPortfolioYesEmail({ ...base, kind: "family", babyNames: null, uses: uses("websiteFaceless") })).text).toContain("only photos where no one's face can be seen");
  });
});

describe("the emails after a family signs", () => {
  beforeEach(() => {
    fake.sent = [];
    fake.release = {
      id: "w1", status: "signed", bookingId: "b1", bookingReference: "TH-1", familyName: "Ana Prueba", children, sessionDate: "2026-12-12", version: WAIVER_VERSION, language: "en",
      textSnapshot: waiverSnapshot("en", waiverFacts({ parentName: "Ana Prueba", children, sessionDate: "2026-12-12" }, "en")), textSha256: "a".repeat(64), uses: uses("website", "social"), firstNameOk: true,
      signerName: "Ana Prueba", relationship: "parent", signaturePng: "iVBORw0KGgo=", signedAt: new Date("2026-12-13T20:14:00Z"), revokedAt: null, revokeNote: null,
    };
  });
  const to = () => fake.sent.map((m) => `${m.to}: ${m.subject}`).sort();

  test("a yes: the parent's copy, and a note to the owner that answers to the family", async () => {
    await sendWaiverEmails("w1");
    expect(to()).toEqual(["ana@example.com: Your signed photo and video release", "owner@example.com: They said yes to the portfolio: Ana Prueba (Baby Luna)"]);
    expect(fake.sent.find((m) => m.to === "owner@example.com")?.replyTo).toBe("ana@example.com");
  });

  test("private: only the parent's copy", async () => {
    fake.release.uses = uses("bts");
    await sendWaiverEmails("w1");
    expect(to()).toEqual(["ana@example.com: Your signed photo and video release"]);
  });
});
