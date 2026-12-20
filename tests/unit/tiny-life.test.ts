import { afterEach, describe, expect, test, vi } from "vitest";
import { isLifestyle, setupsOf } from "@/config/backdrops";
import { activeBadge, bundleOrder, computeQuote, shownBundles } from "@/lib/pricing/engine";
import { builtInCatalog } from "@/lib/pricing/catalog";
import { featuresAsLooks } from "@/lib/pricing/looks";
import { sessionReminderEmail } from "@/emails/SessionReminder";
import { bookingConfirmationEmail } from "@/emails/BookingConfirmation";
import type { BookingDetails } from "@/lib/booking/templates";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

afterEach(() => vi.unstubAllEnvs());
const catalog = () => (vi.stubEnv("VERCEL_ENV", ""), builtInCatalog());
const tinyLife = () => catalog().find((b) => b.id === "tiny-life-at-home")!;

describe("Tiny Life at Home (owner, Nov 28): a candid session without backdrops", () => {
  test("a bundle that says 'No backdrops' (or 'Sin fondos') gets no backdrop picks; the others keep theirs", () => {
    expect(setupsOf(["Up to 2 hours", "No backdrops, no posing"])).toBe(0);
    expect(setupsOf(["Hasta 2 horas", "Sin fondos y sin poses"])).toBe(0);
    expect(setupsOf(["2 setups"])).toBe(2);
    expect(setupsOf([])).toBe(1);
    expect(isLifestyle(tinyLife().features)).toBe(true);
    expect(catalog().filter((b) => isLifestyle(b.features)).map((b) => b.id)).toEqual(["tiny-life-at-home"]);
  });

  test("bundles go cheapest first, Tiny Life at Home too (owner, Dec 20); the middle (default) pick stays Our Little Story", () => {
    const today = "2026-11-28";
    expect([...catalog()].sort(bundleOrder(today)).map((b) => b.id)).toEqual(["little-moments", "our-little-story", "tiny-life-at-home", "forever-little"]);
    const cheap = catalog().map((b) => (b.id === "tiny-life-at-home" ? { ...b, price: 99 } : b));
    expect([...cheap].sort(bundleOrder(today)).map((b) => b.id)).toEqual(["tiny-life-at-home", "little-moments", "our-little-story", "forever-little"]);
    const shown = shownBundles(catalog(), today);
    expect(shown[Math.floor((shown.length - 1) / 2)].id).toBe("our-little-story");
  });

  test("the 'New' label shows through its last day, then goes; a label without a date always shows", () => {
    expect(activeBadge({ badge: "New", badgeEndsOn: "2026-12-28" }, "2026-12-28")).toBe("New");
    expect(activeBadge({ badge: "New", badgeEndsOn: "2026-12-28" }, "2026-12-29")).toBeUndefined();
    expect(activeBadge({ badge: "Most loved", badgeEndsOn: null }, "2027-06-01")).toBe("Most loved");
    expect(activeBadge({ badge: undefined, badgeEndsOn: "2026-12-28" }, "2026-12-01")).toBeUndefined();
  });
});

describe("Tiny Life at Home emails: no backdrops, no newborn prep, the candid photos within 5 days, no tiny movie (owner, Dec 20)", () => {
  const reminder = {
    reference: "TH-20261205-4821",
    parentName: "Sofia Martinez",
    bundleName: "Tiny Life at Home",
    date: "2026-12-05",
    start: "10:00",
    end: "12:00",
    location: "1500 Bay Rd, Miami Beach, FL 33139",
    depositPaid: true,
    setups: 0,
    familyBundle: "Tiny Life at Home",
  };
  const opts = { themeId: "default", today: "2026-12-04", images: "inline" as const };

  const newborn = (m: typeof en) => [...m.emails.prepGuide.items.slice(0, -1), ...m.emails.reminder24.before.night.slice(0, 2), ...m.emails.reminder24.before.day, ...m.emails.reminder24.before.arrive.slice(0, 4), m.emails.backdrops.reminderTitle, m.emails.backdrops.stillTitle, "Sage Green"];

  test("both reminders (owner, Dec 13): what it includes, their own clothes, ready when we arrive; nothing from the newborn ones", async () => {
    for (const [locale, m] of [["en", en], ["es", es]] as const)
      for (const kind of ["72h", "24h"] as const) {
        const mail = await sessionReminderEmail(kind, { ...reminder, looks: { bundle: "Tiny Life at Home", looks: featuresAsLooks(tinyLife().features, "30")! } }, { ...opts, locale, backdropUrl: "https://example.com/backdrop" });
        const { ready, wear } = m.emails.lifestyle.ready;
        for (const line of [ready, ...wear.map((w) => `${w.name}: ${w.text}`), m.emails.deposit.payAfter]) expect(mail.text).toContain(line);
        expect(mail.html).toContain(`<b>${wear[0].name}:</b>`);
        expect(mail.text).toContain("Tiny Life at Home\n- Up to 3 hours\n- Baby + parents + siblings\n- No backdrops, no posing\n- 30 candid photos");
        // only the release line still names the movie: the release's wording waits for the owner (legal)
        expect(mail.text.split("\n").filter((l) => /tiny movie|película/.test(l)).every((l) => l.endsWith(m.emails.lifestyle.arrive[3]))).toBe(true);
        for (const gone of newborn(m as typeof en)) {
          expect(mail.text).not.toContain(gone);
          expect(mail.html).not.toContain(gone);
        }
        expect(mail.html).not.toContain("https://example.com/backdrop");
      }
  });

  test("what it includes: the photo count they booked, in both languages; nothing to list, no box", () => {
    const lines = (features: string[], photos?: string) => featuresAsLooks(features, photos)?.items.map((i) => i.text);
    expect(lines(["Up to 2 hours", "25 candid photos"])).toEqual(["Up to 2 hours", "25 candid photos"]);
    expect(lines(["Hasta 2 horas", "25 fotos espontáneas"], "30")).toEqual(["Hasta 2 horas", "30 fotos espontáneas"]);
    expect(featuresAsLooks([])).toBeNull();
  });

  test("three days before: what we bring, and the button to change the time; the day before: the arrival, numbered", async () => {
    const early = await sessionReminderEmail("72h", reminder, { ...opts, today: "2026-12-02", rescheduleUrl: "https://example.com/move", rescheduleNoticeHours: 48 });
    expect(early.text).toContain(en.emails.lifestyle.reminder72Intro);
    expect(early.text).toContain(`${en.emails.lifestyle.ready.bringTitle}:\n- ${en.emails.lifestyle.ready.bring}`);
    expect(early.html).toContain('href="https://example.com/move"');
    const late = await sessionReminderEmail("24h", reminder, opts);
    expect(late.text).toContain("We bring the lights and cameras");
    expect(late.text).toContain(`${en.emails.reminder24.before.arriveTitle}:\n1. ${en.emails.lifestyle.arrive[0]}\n2. ${en.emails.lifestyle.arrive[1]}`);
  });

  test("confirmation: the candid photos within 5 days by download link, no tiny movie; no prep guide, no backdrop block", async () => {
    const bundle = tinyLife();
    const d = {
      reference: "TH-20261205-4821",
      bundle,
      date: "2026-12-05",
      start: "10:00",
      end: "12:00",
      contact: { parentName: "Sofia Martinez", email: "sofia@example.com", phone: "+13055550199", babyAge: "2–6 weeks" },
      babies: [{ name: "Luna", age: "2–6 weeks" }],
      family: [],
      address: { street: "1500 Bay Rd", city: "Miami Beach", zip: "33139" },
      location: "1500 Bay Rd, Miami Beach, FL 33139",
      pricing: computeQuote(bundle, "2026-11-28"),
      deposit: { amountCents: 5000, status: "paid" },
    } as unknown as BookingDetails;
    const mail = await bookingConfirmationEmail(d, { themeId: "default", images: "inline" });
    expect(mail.text).toContain("Within 5 days of your session, you get your 25 candid photos in a download link we email you.");
    expect(mail.text).not.toContain("tiny movie");
    expect(mail.text).toContain(en.emails.lifestyle.arrival);
    expect(mail.text).toContain(`- ${en.emails.lifestyle.nextPaidLast}`);
    for (const gone of [en.emails.prepGuide.title, en.emails.common.arrival, en.emails.confirmation.next[0], en.emails.deposit.nextLast]) expect(mail.text).not.toContain(gone);
  });
});

describe("the candid photos add-on on a newborn bundle (owner, Nov 28; Dec 20: $130, no tiny movie)", () => {
  const today = "2026-11-28";
  const ols = () => catalog().find((b) => b.id === "our-little-story")!;
  test("+45 minutes, +10 photos, +$130 never discounted; never on Tiny Life at Home itself", async () => {
    const { filmLine, hasFilm, offersFilm, sessionMinutes, withAddons } = await import("@/lib/booking/extra-babies");
    const b = { ...ols(), offer: { enabled: true, price: 224.1, label: "Christmas Offer", endsOn: "2026-12-21" } };
    expect(offersFilm(b)).toBe(true);
    expect(offersFilm(tinyLife())).toBe(false);
    expect(sessionMinutes(b, 1, true)).toBe(b.durationMinutes + 45);
    expect(sessionMinutes(b, 1, false)).toBe(b.durationMinutes);
    const q = withAddons(computeQuote(b, today), b, 1, 0, true);
    expect(q.finalCents).toBe(22410);
    expect(q.addons).toEqual([filmLine(b, true)]);
    expect(q.addons[0]).toMatchObject({ kind: "film", name: "Candid photos", totalCents: 13000, extraMinutes: 45, extraPhotos: 10 });
    expect(q.totalCents).toBe(22410 + 13000);
    expect(hasFilm(q.addons)).toBe(true);
    expect(withAddons(computeQuote(tinyLife(), today), tinyLife(), 1, 0, true).addons).toEqual([]);
  });

  test("added in Leads (owner, Dec 16): only when the minutes after the session, plus the buffer, are free", async () => {
    const { freeAfter } = await import("@/lib/booking/availability");
    const at = (hhmm: string) => new Date(`2026-12-20T${hhmm}:00Z`);
    const end = at("17:00");
    const longer = at("17:45");
    expect(freeAfter(end, longer, [], 30)).toBe(true);
    // the next session at 6:15 PM: 45 min + a 30-min buffer just fit; at 6:10 PM they don't
    expect(freeAfter(end, longer, [{ start: at("18:15"), end: at("19:15") }], 30)).toBe(true);
    expect(freeAfter(end, longer, [{ start: at("18:10"), end: at("19:10") }], 30)).toBe(false);
    // a calendar event in the middle of the added time; one that ended before the session ended doesn't count
    expect(freeAfter(end, longer, [{ start: at("17:20"), end: at("17:30") }], 0)).toBe(false);
    expect(freeAfter(end, longer, [{ start: at("16:00"), end: at("17:00") }], 0)).toBe(true);
  });

  test("6 people counting baby: 1 extra person at the bundle's price; 5 or fewer: none", async () => {
    const { extraPersonLine } = await import("@/lib/booking/extra-babies");
    expect(extraPersonLine(tinyLife(), 1, 5)).toMatchObject({ kind: "extra_person", quantity: 1, totalCents: 7500 });
    expect(extraPersonLine(tinyLife(), 1, 4)).toBeNull();
  });

  test("the confirmation lists the candid photos and never promises a tiny movie", async () => {
    const b = ols();
    const { withAddons } = await import("@/lib/booking/extra-babies");
    const d = {
      reference: "TH-20261205-4821", bundle: b, date: "2026-12-05", start: "10:00", end: "12:45",
      contact: { parentName: "Sofia Martinez", email: "sofia@example.com", phone: "+13055550199", babyAge: "2–6 weeks" },
      babies: [{ name: "Luna", age: "2–6 weeks" }], family: [], address: { street: "1500 Bay Rd", city: "Miami Beach", zip: "33139" },
      location: "1500 Bay Rd, Miami Beach, FL 33139", pricing: withAddons(computeQuote(b, today), b, 1, 0, true), deposit: { amountCents: 5000, status: "paid" },
    } as unknown as BookingDetails;
    const mail = await bookingConfirmationEmail(d, { themeId: "default", images: "inline" });
    expect(mail.text).toContain(`- ${en.emails.deposit.nextLast}`);
    expect(mail.text).toContain("Candid photos: 1 × $130 = $130");
    expect(mail.text).not.toContain("tiny movie");
  });
});
