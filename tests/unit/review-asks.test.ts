import { describe, expect, test, vi } from "vitest";
import { pickedStars, reviewReminderWindow, reviewStarUrl } from "@/lib/reviews/asks";
import { galleryDeliveredEmail } from "@/emails/GalleryDelivered";
import { sneakPeekEmail } from "@/emails/AfterSession";
import { paymentLinkEmail } from "@/emails/PaymentLink";
import { reviewReminderEmail } from "@/emails/ReviewReminder";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { galleryAndReviewText } from "@/lib/gallery/link-text";

vi.mock("server-only", () => ({}));

// Owner, Dec 17: ask for a review in the sneak peek, the payment link (after the session), the paid page, the gallery
// (after picks, and on top when delivered), one reminder a week later, and a text from Leads.
const details = { reference: "TH-TEST1", parentName: "Ana Lopez", babyName: "Mia", bundleName: "Little Moments" };
const review = "https://www.tinyhumans.photography/review?b=TH-TEST1&s=sig";
const stars = (html: string) => [1, 2, 3, 4, 5].every((n) => html.includes(`href="${review.replace(/&/g, "&amp;")}&amp;r=${n}"`));

describe("star links", () => {
  test("a tapped star opens the form with that star picked", () => {
    expect(reviewStarUrl(review, 5)).toBe(`${review}&r=5`);
    expect(reviewStarUrl("/review", 3)).toBe("/review?r=3");
    expect(pickedStars("4")).toBe(4);
    for (const bad of [null, "", "0", "6", "2.5", "x"]) expect(pickedStars(bad)).toBe(0);
  });
});

describe("review asks in the emails", () => {
  test("sneak peek: \"Loving your first look?\" with five stars, only with a review link", async () => {
    const opts = { themeId: "default", galleryUrl: "https://example.com/g", favorites: "20", amountCents: 0, paid: true, images: "inline" as const };
    const mail = await sneakPeekEmail(details, { ...opts, reviewUrl: review });
    expect(mail.html).toContain("Loving your first look?");
    expect(stars(mail.html)).toBe(true);
    expect(mail.text).toContain(`Tell us about your session: ${review}`);
    const none = await sneakPeekEmail(details, opts);
    expect(none.html).not.toContain("Loving your first look?");
  });

  test("finished gallery: \"How did we do?\" right under the gallery button, before the referral", async () => {
    const opts = { themeId: "default", galleryUrl: "https://example.com/g", images: "inline" as const };
    const mail = await galleryDeliveredEmail(details, { ...opts, reviewUrl: review });
    expect(stars(mail.html)).toBe(true);
    const [button, ask, referral] = ["View your gallery", "How did we do?", "Know someone expecting?"].map((s) => mail.html.indexOf(s));
    expect(button).toBeGreaterThan(-1);
    expect(button).toBeLessThan(ask);
    expect(ask).toBeLessThan(referral);
    // they already left a review: no ask
    const done = await galleryDeliveredEmail(details, opts);
    expect(done.html).not.toContain("How did we do?");
    expect(done.text).not.toContain("Tell us about your session");
  });

  test("payment link: a small ask under the pay button, only when given (after the session)", async () => {
    const opts = { themeId: "default", amountCents: 24900, payUrl: "https://example.com/pay", date: "2026-12-20", images: "inline" as const };
    const mail = await paymentLinkEmail(details, { ...opts, reviewUrl: review });
    expect(mail.html.indexOf("Pay $249")).toBeLessThan(mail.html.indexOf("Loved your session?"));
    expect(mail.html).toContain("Leave a review");
    expect((await paymentLinkEmail(details, opts)).html).not.toContain("Leave a review");
  });

  test("the reminder, in English and Spanish", async () => {
    const mail = await reviewReminderEmail({ themeId: "default", parentName: "Ana Lopez", babyName: "Mia", reviewUrl: review, images: "inline" });
    expect(mail.subject).toBe("A tiny favor, Ana?");
    expect(mail.html).toContain("your session with Mia");
    expect(stars(mail.html)).toBe(true);
    expect(mail.text).toContain("This is the only reminder we'll send.");
    const sp = await reviewReminderEmail({ themeId: "default", parentName: "Ana Lopez", babyName: null, reviewUrl: review, images: "inline", locale: "es" });
    expect(sp.subject).toBe("¿Un favorcito, Ana?");
    expect(sp.html).toContain("tu sesión con tu bebé");
  });

  test("every ask says it helps us reach more families (owner, Dec 17), in both languages", () => {
    for (const text of [en.emails.reviewAsk.smsBody, en.emails.reviewAsk.peekText, en.emails.reviewAsk.galleryText, en.emails.reviewAsk.payText, en.gallery.rvP, en.gallery.rvEditP, en.pay.review.text]) expect(text).toContain("reach more families");
    for (const text of [es.emails.reviewAsk.smsBody, es.emails.reviewAsk.peekText, es.emails.reviewAsk.galleryText, es.emails.reviewAsk.payText, es.gallery.rvP, es.gallery.rvEditP, es.pay.review.text]) expect(text).toContain("llegar a más familias");
    for (const text of [en.emails.reviewAsk.smsBody, es.emails.reviewAsk.smsBody]) expect(text).toContain("{url}");
  });

  test("Text gallery and review: one text with their gallery and their review link (owner, Dec 19), in their language", () => {
    const sentEn = galleryAndReviewText({ parentName: "Ana Lopez", babyName: "Mia", locale: "en" }, review);
    expect(sentEn).toBe(`Hi Ana! Your finished photos are ready: https://www.tinyhumans.photography/gallery Sign in with the email you booked with and we'll send you a code. It was such a joy photographing Mia. If you have a minute, would you leave us a short review? It would help us reach more families like yours. ${review} Thank you! Tiny Humans`);
    const sentEs = galleryAndReviewText({ parentName: "Ana Lopez", babyName: null, locale: "es" }, review);
    expect(sentEs).toContain("Tus fotos finales ya están listas: https://www.tinyhumans.photography/es/gallery ");
    expect(sentEs).toContain(`Nos encantó fotografiar a ${es.emails.confirmation.babyFallback}.`);
    expect(sentEs).toContain(`llegar a más familias como la tuya. ${review} ¡Gracias!`);
    // no em dashes in what families read, and nothing left unfilled
    for (const text of [sentEn, sentEs]) expect(text).not.toMatch(/—|\{/);
  });
});

describe("the reminder's timing", () => {
  test("gallery emails sent 7 to 10 days ago; older families are left alone", () => {
    const now = new Date("2026-12-24T14:00:00Z");
    const { after, upTo } = reviewReminderWindow(now);
    expect(upTo.toISOString()).toBe("2026-12-17T14:00:00.000Z");
    expect(after.toISOString()).toBe("2026-12-14T14:00:00.000Z");
  });
});
