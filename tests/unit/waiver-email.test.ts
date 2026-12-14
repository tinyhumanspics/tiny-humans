import { describe, expect, test } from "vitest";
import { waiverCopyEmail } from "@/emails/WaiverCopy";
import { waiverFacts } from "@/lib/waiver/facts";
import { waiverSnapshot, WAIVER_USES, WAIVER_VERSION, type WaiverUses } from "@/lib/waiver/text";
import { V3_SNAPSHOT } from "../e2e/fixtures/waiver-v3";

const NONE = Object.fromEntries(WAIVER_USES.map((k) => [k, false])) as WaiverUses;
const facts = (lang: "en" | "es") => waiverFacts({ parentName: "Maria Morales", children: [{ name: "Sofia", age: "Newborn (0–2 weeks)" }], sessionDate: "2026-11-16" }, lang);
const details = (lang: "en" | "es") => ({
  reference: "TH-20261103-4821",
  signerName: "Maria Morales",
  relationship: "parent" as const,
  signedAt: "2026-11-16T15:42:00.000Z",
  uses: { ...NONE, portfolio: true, bts: true },
  firstNameOk: true,
  snapshot: waiverSnapshot(lang, facts(lang)),
  sha256: "3f9c2b7e41d0a8c65e17b9d2f40a6c13e8b7d5f2a91c04e6b3d8f7a2c5e19b40",
  signaturePng: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
});

describe("the parent's copy of the photo and video release (owner, Nov 11)", () => {
  test("the exact words they signed, each choice ✓/✗, the signature (inline image) and when", async () => {
    const mail = await waiverCopyEmail(details("en"), { themeId: "default" });
    expect(mail.subject).toBe("Your signed photo and video release");
    expect(mail.html).toContain("May we add your photos to our portfolio?");
    expect(mail.text).toContain("This could help us reach more families");
    expect(mail.text).toContain("✓ Your answer: Yes, add our photos to the portfolio. Includes our website, and Instagram and Facebook posts, Stories and Reels");
    expect(mail.text).toContain("   No, keep our photos private. We won't use them");
    expect(mail.text.match(/Your answer/g)).toHaveLength(1);
    expect(mail.text).toContain("✗ No  Ads for Tiny Humans on Instagram and Facebook");
    expect(mail.text).toContain("OK to use Sofia's first name in captions");
    expect(mail.text).toContain("Signed on Monday, November 16, 2026 at 10:42 AM (Miami time)");
    expect(mail.text).toContain(`Version ${WAIVER_VERSION} · Record 3f9c2b7e41d0a8c6 · Booking TH-20261103-4821`);
    expect(mail.html).toContain("cid:th-waiver-signature");
    expect(mail.attachments.some((a) => a.contentId === "th-waiver-signature" && a.contentType === "image/png")).toBe(true);
  });

  test("without baby's face, or private: that answer is the one marked (owner, Dec 13)", async () => {
    const faceless = await waiverCopyEmail({ ...details("en"), uses: { ...NONE, faceless: true } }, { themeId: "default" });
    expect(faceless.text).toContain("✓ Your answer: Yes, but without our baby's face.");
    const none = await waiverCopyEmail({ ...details("es"), uses: NONE }, { themeId: "default" });
    expect(none.text).toContain("✓ Tu respuesta: No, mantengan nuestras fotos privadas.");
  });

  test("a copy signed before Dec 13 keeps its own words: a Yes or No on each place, no portfolio question", async () => {
    const old = await waiverCopyEmail({ ...details("en"), snapshot: V3_SNAPSHOT, uses: { ...NONE, website: true, btsPhotos: true } }, { themeId: "default" });
    expect(old.text).toContain("✓ Yes  Our website and online portfolio (tinyhumans.photography)");
    expect(old.text).toContain("✗ No  Tiny Humans Instagram and Facebook: posts, Stories and Reels");
    expect(old.text).toContain("✓ Yes  Behind-the-scenes photos (we don't show your faces, only the setup we create)");
    expect(old.text).not.toContain("add your photos to our portfolio");
    expect(old.text).not.toContain("reach more families");
    expect(old.html).not.toContain("Your answer");
    expect(old.text.indexOf("Where we may share them")).toBeLessThan(old.text.indexOf("What we promise"));
  });

  test("in the language they signed in", async () => {
    const mail = await waiverCopyEmail(details("es"), { themeId: "default" });
    expect(mail.subject).toBe("Tu autorización de fotos y videos firmada");
    expect(mail.text).toContain("✓ Sí");
    expect(mail.text).toContain("hora de Miami");
  });

  test("a button to their own copy on the website (print or save as PDF), when the link can be made (owner, Nov 11)", async () => {
    const copyUrl = "https://www.tinyhumans.photography/waiver?w=5d6e7f80-1111-4222-8333-944455556666&s=abcdefghijklmnopqrstuv";
    const mail = await waiverCopyEmail({ ...details("en"), copyUrl }, { themeId: "default" });
    expect(mail.html).toContain("See or print your copy");
    expect(mail.html).toContain(`href="${copyUrl.replace("&", "&amp;")}"`);
    expect(mail.text).toContain(`Your copy online (print or save as PDF): ${copyUrl}`);
    const es = await waiverCopyEmail({ ...details("es"), copyUrl }, { themeId: "default" });
    expect(es.html).toContain("Ver o imprimir tu copia");
    const none = await waiverCopyEmail(details("en"), { themeId: "default" });
    expect(none.html).not.toContain("See or print your copy");
  });
});
