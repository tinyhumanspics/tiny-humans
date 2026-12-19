import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { getAvailabilityRules } from "@/lib/availability/server";
import { balanceDueCents } from "@/lib/booking/after-session";
import { generateBookingReference } from "@/lib/booking/reference";
import { saveBookingTerms } from "@/lib/booking/terms";
import { addDaysKey, todayInZone, zonedTimeToUtc } from "@/lib/booking/timezone";
import { getDb, isUniqueViolation } from "@/lib/db/client";
import { bookingPayments, bookings, type Booking } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { activeOffer, toCents } from "@/lib/pricing/engine";
import { getCatalog } from "@/lib/pricing/server";
import { GalleryInputError, scheduleClientFolders } from "./server";
import type { TestFamily, TestFamilyInput } from "./types";

/**
 * "Try it with a test family" (owner, Dec 4: "I can put my email and stuff like that so we can see how it works and
 * allow me to delete it so it's not on the records"). A confirmed booking with the owner's own email, flagged is_test:
 * no money (no deposit; "Pretend they paid" instead of Stripe), no Outlook event, no confirmation email, nothing to
 * Meta. Its session was yesterday at 5 AM, so it's ready for the sneak peek and no reminder email ever goes out. It
 * gets the client gallery even with the switch off, so the owner can try it before turning it on for families. One at
 * a time; Leads → Delete Lead removes it with its gallery (its OneDrive folder stays).
 */

const view = (b: Booking): TestFamily => ({ reference: b.bookingReference, parentName: b.parentName, email: b.email, babyName: b.babyName, locale: b.locale });

export async function testFamily(): Promise<TestFamily | null> {
  const [b] = await getDb().select().from(bookings).where(and(eq(bookings.isTest, true), ne(bookings.status, "cancelled"))).limit(1);
  return b ? view(b) : null;
}

export async function makeTestFamily(input: TestFamilyInput): Promise<TestFamily> {
  const open = await testFamily();
  if (open) throw new GalleryInputError(`You already have a test family (${open.parentName}, ${open.reference}). Delete it in Leads first.`);
  const bundle = (await getCatalog()).find((b) => b.id === input.bundleId && b.active !== false);
  if (!bundle) throw new GalleryInputError("Pick a bundle.");
  const tz = bookingRules.timeZone;
  const today = todayInZone(tz);
  const day = addDaysKey(today, -1);
  const regularCents = toCents(bundle.price);
  const offer = activeOffer(bundle, today);
  const finalCents = offer?.cents ?? regularCents;
  let row: Booking | undefined;
  for (let attempt = 0; attempt < 4 && !row; attempt++) {
    try {
      [row] = await getDb()
        .insert(bookings)
        .values({
          id: randomUUID(),
          bookingReference: generateBookingReference(),
          packageId: bundle.id,
          packageName: bundle.name,
          packagePrice: Math.round(finalCents / 100),
          regularPriceCents: regularCents,
          offerPriceCents: offer?.cents ?? null,
          offerLabel: offer?.label ?? null,
          finalPriceCents: finalCents,
          pricingType: offer ? "offer" : "regular",
          packageInclusions: bundle.features,
          parentName: input.firstName,
          email: input.email,
          phone: "",
          locale: input.locale,
          babyName: input.babyName || null,
          babyAge: "",
          locationAddress: "",
          sessionDate: day,
          sessionStart: zonedTimeToUtc(day, "05:00", tz),
          sessionEnd: zonedTimeToUtc(day, "06:00", tz),
          timezone: tz,
          notes: "Test family (made in /admin → Settings to try the client gallery). Delete it when you're done.",
          status: "confirmed",
          isTest: true,
        })
        .returning();
    } catch (err) {
      if (isUniqueViolation(err, "booking_reference")) continue;
      log.error("gallery", "Test family not made", { error: err as Error });
      throw new GalleryInputError("The test family couldn't be made (yesterday 5 AM is taken?). Please try again.");
    }
  }
  if (!row) throw new GalleryInputError("The test family couldn't be made. Please try again.");
  const notice = await getAvailabilityRules().then((r) => r.limits.rescheduleNoticeHours).catch(() => 48);
  await saveBookingTerms(row.id, notice, bundle.photos, row.bookingReference);
  // its OneDrive folder, like a real booking's: Clients/Baby <name> with 1 Sneak peek and 3 Finished pictures
  scheduleClientFolders(row.id);
  log.info("gallery", "Test family made", { reference: row.bookingReference });
  return view(row);
}

/** "Pretend they paid" (test family only): the balance counts as paid, or not. No money moves. */
export async function setTestPaid(row: Booking, paid: boolean): Promise<void> {
  if (!row.isTest) throw new GalleryInputError("Only a test family can pretend to pay.");
  const db = getDb();
  if (!paid) {
    await db.delete(bookingPayments).where(eq(bookingPayments.bookingId, row.id));
    return;
  }
  const now = new Date();
  const amountCents = await balanceDueCents(row);
  await db
    .insert(bookingPayments)
    .values({ bookingId: row.id, amountCents, status: "paid", paidAt: now })
    .onConflictDoUpdate({ target: bookingPayments.bookingId, set: { amountCents, status: "paid", paidAt: now, updatedAt: now } });
}
