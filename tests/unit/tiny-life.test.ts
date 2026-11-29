import { afterEach, describe, expect, test, vi } from "vitest";
import { isLifestyle, setupsOf } from "@/config/backdrops";
import { activeBadge, bundleOrder, computeQuote, shownBundles } from "@/lib/pricing/engine";
import { builtInCatalog } from "@/lib/pricing/catalog";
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

  test("it is listed after the newborn bundles, even when it costs less; the middle (default) pick stays Our Little Story", () => {
    const today = "2026-11-28";
    const cheap = catalog().map((b) => (b.id === "tiny-life-at-home" ? { ...b, price: 99 } : b));
    expect([...cheap].sort(bundleOrder(today)).map((b) => b.id)).toEqual(["little-moments", "our-little-story", "forever-little", "tiny-life-at-home"]);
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

describe("Tiny Life at Home emails: no backdrops, no newborn prep, the tiny movie within 5 days", () => {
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

  test("day-before reminder: our cameras, the family line and its own arrival; no backdrop ask, no wrap-and-feed steps", async () => {
    const mail = await sessionReminderEmail("24h", reminder, opts);
    const b = en.emails.reminder24.before;
    expect(mail.text).toContain("We come with our cameras and follow your family at home: no backdrops, no posing.");
    expect(mail.text).toContain(`${b.arriveTitle}:\n1. Booked Tiny Life at Home?`);
    expect(mail.text).toContain(`2. ${en.emails.lifestyle.arrive[0]}`);
    for (const gone of [b.night[0], b.day[0], b.arrive[0], en.emails.backdrops.stillTitle, en.emails.reminder24.intro.slice(-40)]) expect(mail.text).not.toContain(gone);
    const spanish = await sessionReminderEmail("24h", reminder, { ...opts, locale: "es" });
    expect(spanish.text).toContain(es.emails.lifestyle.arrive[0]);
  });

  test("confirmation: photos and the tiny movie within 5 days by download link; no prep guide, no backdrop block", async () => {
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
    expect(mail.text).toContain("Within 5 days of your session, you get your 25 candid photos and your tiny movie in a download link we email you.");
    expect(mail.text).toContain(en.emails.lifestyle.arrival);
    expect(mail.text).toContain(`- ${en.emails.lifestyle.nextPaidLast}`);
    for (const gone of [en.emails.prepGuide.title, en.emails.common.arrival, en.emails.confirmation.next[0], en.emails.deposit.nextLast]) expect(mail.text).not.toContain(gone);
  });
});

describe("the Tiny Life add-on on a newborn bundle (owner, Nov 28)", () => {
  const today = "2026-11-28";
  const ols = () => catalog().find((b) => b.id === "our-little-story")!;
  test("+45 minutes, +10 photos, +$199 never discounted; never on Tiny Life at Home itself", async () => {
    const { filmLine, hasFilm, offersFilm, sessionMinutes, withAddons } = await import("@/lib/booking/extra-babies");
    const b = { ...ols(), offer: { enabled: true, price: 224.1, label: "Christmas Offer", endsOn: "2026-12-21" } };
    expect(offersFilm(b)).toBe(true);
    expect(offersFilm(tinyLife())).toBe(false);
    expect(sessionMinutes(b, 1, true)).toBe(b.durationMinutes + 45);
    expect(sessionMinutes(b, 1, false)).toBe(b.durationMinutes);
    const q = withAddons(computeQuote(b, today), b, 1, 0, true);
    expect(q.finalCents).toBe(22410);
    expect(q.addons).toEqual([filmLine(b, true)]);
    expect(q.addons[0]).toMatchObject({ kind: "film", name: "Tiny Life at Home moments", totalCents: 19900, extraMinutes: 45, extraPhotos: 10 });
    expect(q.totalCents).toBe(22410 + 19900);
    expect(hasFilm(q.addons)).toBe(true);
    expect(withAddons(computeQuote(tinyLife(), today), tinyLife(), 1, 0, true).addons).toEqual([]);
  });

  test("6 people counting baby: 1 extra person at the bundle's price; 5 or fewer: none", async () => {
    const { extraPersonLine } = await import("@/lib/booking/extra-babies");
    expect(extraPersonLine(tinyLife(), 1, 5)).toMatchObject({ kind: "extra_person", quantity: 1, totalCents: 7500 });
    expect(extraPersonLine(tinyLife(), 1, 4)).toBeNull();
  });

  test("the confirmation says the tiny movie arrives within 5 days, before the paying line", async () => {
    const b = ols();
    const { withAddons } = await import("@/lib/booking/extra-babies");
    const d = {
      reference: "TH-20261205-4821", bundle: b, date: "2026-12-05", start: "10:00", end: "12:45",
      contact: { parentName: "Sofia Martinez", email: "sofia@example.com", phone: "+13055550199", babyAge: "2–6 weeks" },
      babies: [{ name: "Luna", age: "2–6 weeks" }], family: [], address: { street: "1500 Bay Rd", city: "Miami Beach", zip: "33139" },
      location: "1500 Bay Rd, Miami Beach, FL 33139", pricing: withAddons(computeQuote(b, today), b, 1, 0, true), deposit: { amountCents: 5000, status: "paid" },
    } as unknown as BookingDetails;
    const mail = await bookingConfirmationEmail(d, { themeId: "default", images: "inline" });
    const lines = mail.text.split("\n");
    const film = lines.findIndex((l) => l === `- ${en.emails.confirmation.filmNext}`);
    expect(film).toBeGreaterThan(0);
    expect(lines[film + 1]).toBe(`- ${en.emails.deposit.nextLast}`);
    expect(mail.text).toContain("Tiny Life at Home moments: 1 × $199 = $199");
  });
});
