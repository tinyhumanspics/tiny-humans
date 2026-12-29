import { describe, expect, test } from "vitest";
import { sneakPeekEmail } from "@/emails/AfterSession";
import { extrasReadyEmail } from "@/emails/ExtrasReady";
import { galleryClosingEmail } from "@/emails/GalleryClosing";
import { galleryCodeEmail } from "@/emails/GalleryCode";
import { internalPicksInEmail } from "@/emails/Internal";

describe("client gallery emails (brief 09)", () => {
  test("the sign-in code: in the subject and the body, 10 minutes, in the page's language", async () => {
    const en = await galleryCodeEmail({ code: "482913", parentName: "Maria Lopez", babyName: "Mateo", themeId: "default", images: "inline" });
    expect(en.subject).toBe("Your Tiny Humans code: 482913");
    expect(en.html).toContain("482913");
    expect(en.text).toContain("Type it on the gallery page to open Baby Mateo's photos.");
    expect(en.text).toContain("It works for 10 minutes.");
    const es = await galleryCodeEmail({ code: "482913", parentName: "Maria Lopez", babyName: null, themeId: "christmas", locale: "es", images: "inline" });
    expect(es.subject).toBe("Tu código de Tiny Humans: 482913");
    expect(es.text).toContain("Aquí está tu código, Maria");
    expect(es.text).toContain("las fotos de tu bebé");
  });

  test("Picks in (to the owner): how many, the folder, extra rounds say so", async () => {
    const base = { reference: "TH-1", parentName: "Maria Lopez", babyName: "Mateo", bundleName: "Our Little Story", limit: 20, folder: "OneDrive › Tiny Humans/Clients/Baby Mateo/Their picks", leadUrl: "https://example.com/admin/leads?lead=TH-1", again: false, at: new Date("2026-12-01T20:14:00Z") };
    const first = await internalPicksInEmail({ ...base, sentNow: 20, sentTotal: 20, bought: [] });
    expect(first.subject).toBe("Picks in: Maria Lopez chose 20 photos (Baby Mateo)");
    expect(first.text).toContain("Picks: 20 of 20");
    expect(first.text).toContain("Their picks folder: OneDrive › Tiny Humans/Clients/Baby Mateo/Their picks");
    const extra = await internalPicksInEmail({ ...base, limit: 26, sentNow: 2, sentTotal: 22, bought: ["IMG_0021.jpg", "IMG_0022.jpg"] });
    expect(extra.subject).toBe("Picks in: Maria Lopez chose 2 extra photos (Baby Mateo)");
    expect(extra.text).toContain("22 of 26 (2 new extra photos)");
    // which ones they bought (owner, Dec 13)
    expect(extra.text).toContain("Extra photos they bought: 2: IMG_0021.jpg, IMG_0022.jpg");
    expect(first.text).not.toContain("Extra photos they bought");
    // what the delivery reminder reads (owner, Dec 29); left out while the other parent is still choosing
    expect(first.text).not.toContain("Photos to deliver");
    const bw = await internalPicksInEmail({ ...base, limit: 8, sentNow: 8, sentTotal: 8, bought: [], bw: { names: ["DSC07504.ARW"], total: 1, extra: 0, free: 1, cents: 0 }, toDeliver: "9 (8 picks + 1 in black and white)" });
    expect(bw.text).toContain("Photos to deliver: 9 (8 picks + 1 in black and white)");
    // after "Reopen sneak peek" (owner, Dec 14)
    const again = await internalPicksInEmail({ ...base, again: true, sentNow: 20, sentTotal: 20, bought: [], folder: "OneDrive › Tiny Humans/Clients/Baby Mateo/Their picks updated" });
    expect(again.subject).toBe("Picks updated: Maria Lopez chose again, 20 photos (Baby Mateo)");
    expect(again.text).toContain("Maria Lopez chose again for Baby Mateo: 20 photos. Use these, not the ones from before.");
    expect(again.text).toContain("Their picks updated");
  });

  test("the sneak peek email no longer says what the bundle includes (owner, Dec 3)", async () => {
    const mail = await sneakPeekEmail({ reference: "TH-1", parentName: "Maria Lopez", babyName: "Mateo", bundleName: "Our Little Story" }, { themeId: "default", galleryUrl: "https://www.tinyhumans.photography/gallery", favorites: "25", amountCents: 0, paid: true, images: "inline" });
    expect(mail.subject).toBe("Your sneak peek is here, Maria! Choose your 25 favorites");
    expect(mail.text).toContain("- Tap the heart on your 25 favorite photos.\n");
    expect(mail.text).not.toContain("includes 25 edited photos");
    expect(mail.text).toContain("https://www.tinyhumans.photography/gallery");
  });

  test("they still owe their balance: the sneak peek email says what opens once it's paid (owner, Dec 26)", async () => {
    const details = { reference: "TH-1", parentName: "Maria Lopez", babyName: "Mateo", bundleName: "Our Little Story" };
    const opts = { themeId: "default", galleryUrl: "https://www.tinyhumans.photography/gallery", favorites: "25", amountCents: 24900, paid: false, payUrl: "https://www.tinyhumans.photography/pay?b=TH-1", images: "inline" as const };
    const line = "Once it's paid, you can open every photo big and send us your picks.";
    const waits = await sneakPeekEmail(details, { ...opts, payFirst: true });
    expect(waits.text).toContain(`${line}\nPay $249 by card: https://www.tinyhumans.photography/pay?b=TH-1`);
    expect(waits.html).toContain("open every photo big and send us your picks.");
    expect((await sneakPeekEmail(details, opts)).text).not.toContain(line);
    expect((await sneakPeekEmail(details, { ...opts, paid: true, payUrl: undefined, payFirst: true })).text).not.toContain(line);
  });

  test("your extra photos are ready (owner, Dec 4): the gallery button, in the family's language", async () => {
    const en = await extrasReadyEmail({ parentName: "Maria Lopez", galleryUrl: "https://www.tinyhumans.photography/gallery", themeId: "default", images: "inline" });
    expect(en.subject).toBe("Your extra photos are ready, Maria!");
    expect(en.text).toContain("Your extra photos are here, Maria");
    expect(en.text).toContain("https://www.tinyhumans.photography/gallery");
    expect(en.html).toContain('href="https://www.tinyhumans.photography/gallery"');
    const es = await extrasReadyEmail({ parentName: "Maria Lopez", galleryUrl: "https://www.tinyhumans.photography/es/gallery", themeId: "christmas", locale: "es", images: "inline" });
    expect(es.subject).not.toBe(en.subject);
    expect(es.text).toContain("Maria");
    expect(es.text).toContain("https://www.tinyhumans.photography/es/gallery");
  });

  test("your RAW files are ready (owner, Dec 15): where to download them, in the family's language", async () => {
    const en = await extrasReadyEmail({ kind: "raw", parentName: "Maria Lopez", galleryUrl: "https://www.tinyhumans.photography/gallery", themeId: "default", images: "inline" });
    expect(en.subject).toBe("Your RAW files are ready, Maria!");
    expect(en.text).toContain("Your RAW files are here, Maria");
    expect(en.text).toContain("Lightroom or Photoshop");
    expect(en.text).toContain("Open your gallery: https://www.tinyhumans.photography/gallery");
    const es = await extrasReadyEmail({ kind: "raw", parentName: "Maria Lopez", galleryUrl: "https://www.tinyhumans.photography/es/gallery", themeId: "christmas", locale: "es", images: "inline" });
    expect(es.subject).toBe("¡Tus archivos RAW están listos, Maria!");
    expect(es.text).toContain("https://www.tinyhumans.photography/es/gallery");
  });

  test("closes in 7 days: the date, the gallery button, and the pay button only while they owe", async () => {
    const base = { parentName: "Maria Lopez", date: "March 4, 2027", galleryUrl: "https://www.tinyhumans.photography/gallery", themeId: "default", images: "inline" as const };
    const paid = await galleryClosingEmail({ ...base, pay: null });
    expect(paid.subject).toBe("Your Tiny Humans gallery closes in 7 days");
    expect(paid.text).toContain("Save your photos, Maria");
    expect(paid.text).toContain("Your gallery closes on March 4, 2027. Download your photos before then.");
    expect(paid.text).toContain("Open your gallery: https://www.tinyhumans.photography/gallery");
    expect(paid.html).toContain('href="https://www.tinyhumans.photography/gallery"');
    expect(paid.text).not.toContain("Still to pay");
    const owing = await galleryClosingEmail({ ...base, pay: { amountCents: 14900, url: "https://www.tinyhumans.photography/pay?b=TH-1&s=x" } });
    expect(owing.text).toContain("Still to pay: $149.");
    expect(owing.html).toContain('href="https://www.tinyhumans.photography/pay?b=TH-1&amp;s=x"');
    const es = await galleryClosingEmail({ ...base, date: "4 de marzo de 2027", galleryUrl: "https://www.tinyhumans.photography/es/gallery", pay: null, themeId: "christmas", locale: "es" });
    expect(es.subject).toBe("Tu galería de Tiny Humans cierra en 7 días");
    expect(es.text).toContain("Tu galería cierra el 4 de marzo de 2027.");
  });
});
