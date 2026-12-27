import "server-only";
import { and, eq } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { setupsOf } from "@/config/backdrops";
import { offeredProps, propsAllowed } from "@/config/props";
import { getDb } from "@/lib/db/client";
import { bookingAccess, bookingBabies, bookingConsents, bookings, type Booking } from "@/lib/db/schema";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { internalBackdropEmail } from "@/lib/email";
import { scheduleFolderName } from "@/lib/gallery/server";
import { log } from "@/lib/log";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";
import { updateCalendarEventBody } from "@/lib/microsoft/calendar";
import { accessFor } from "./access";
import { babiesFor, saveBabyGenders, type GenderChoice } from "./addons";
import { backdropsFor, saveBackdrops, type Looks } from "./backdrops";
import { familyLooks, syncExtraLooks } from "./extras";
import { checkFamilyProps, extrasIn, type LookOffer } from "./extras-lines";
import { addonsFor } from "./addons";
import { findByCancelToken } from "./cancellation";
import { BookingError } from "./errors";
import { detailsFromRow, homeOf } from "./details";
import { eventBodyHtml, eventSubject, formatAddress } from "./templates";
import { addDaysKey, todayInZone } from "./timezone";
import en from "@/messages/en.json";
import { site } from "@/config/site";
import { fill } from "@/lib/email/messages";

/**
 * "Prepare for your session" (/backdrop?t=<management token>, brief 02): the details that left the booking form. The
 * home's street, gate/parking notes, the baby's name and boy or girl (owner, Nov 19), the backdrops and the photo-use
 * permission, saved where the
 * booking keeps them (Leads, the Outlook event and the emails show them as usual). Open until the day before.
 */
export interface BackdropView {
  bundleId: string;
  bundleName: string;
  date: string;
  start: string;
  firstName: string;
  /** How many they can pick (one per setup). */
  setups: number;
  picks: string[];
  /** The props for their looks after Cozy Wrap (owner, Dec 15): how many (setups - 1) and which they picked. */
  propsAllowed: number;
  props: string[];
  /** Extra looks they can add themselves (owner, Dec 15): price, photos and how many; null = none (or paid in full). */
  extraLook: LookOffer | null;
  /** Paid in full: extra looks already on the booking stay (they can swap the props, not add or drop one). */
  paid: boolean;
  /** Until the day before the session (Miami time), and not cancelled. */
  canChange: boolean;
  status: "active" | "cancelled" | "past";
  /** Their home: empty street = still to come (a booking made from a website request). The ZIP code isn't editable. */
  home: { street: string; city: string; zip: string; accessNotes: string };
  /** One per baby. */
  babyNames: string[];
  /** Boy or girl per baby ("" = not said); empty when the booking has no baby rows to attach it to. */
  babyGenders: GenderChoice[];
  /** "OK to feature our photos" (unticked = no). */
  photos: boolean;
}

/** What the page saves: the backdrops, and the rest when the page sends it. */
export interface PrepareInput {
  picks: string[];
  /** Left out = unchanged. */
  props?: string[];
  home?: { street: string; city: string; accessNotes?: string };
  babyNames?: string[];
  babyGenders?: GenderChoice[];
  photos?: boolean;
}

const localTime = (d: Date, tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
const closedText = () => fill(en.backdropPage.closed, { phone: site.contact.phone });

export function canChangeBackdrop(row: Booking, now = new Date()): boolean {
  return row.status !== "cancelled" && todayInZone(bookingRules.timeZone, now) < addDaysKey(row.sessionDate, -1);
}

async function viewOf(row: Booking, now = new Date()): Promise<BackdropView> {
  const [[saved], [access], babies, [consent], looks] = await Promise.all([
    backdropsFor([row.id]),
    accessFor([row.id]),
    babiesFor([row.id]),
    getDb().select().from(bookingConsents).where(eq(bookingConsents.bookingId, row.id)).limit(1).catch(() => []),
    familyLooks(row),
  ]);
  const status = row.status === "cancelled" ? "cancelled" : row.sessionStart.getTime() <= now.getTime() ? "past" : "active";
  const canChange = status === "active" && canChangeBackdrop(row, now);
  return {
    bundleId: row.packageId,
    bundleName: row.packageName,
    date: row.sessionDate,
    start: localTime(row.sessionStart, row.timezone),
    firstName: row.parentName.split(" ")[0],
    setups: setupsOf(row.packageInclusions ?? []),
    picks: saved?.picks ?? [],
    propsAllowed: propsAllowed(setupsOf(row.packageInclusions ?? [])),
    props: saved?.props ?? [],
    extraLook: canChange ? looks.offer : null,
    paid: looks.paid,
    canChange,
    status,
    home: { ...homeOf(row.locationAddress), accessNotes: access?.notes ?? "" },
    babyNames: (babies.get(row.id) ?? [{ name: row.babyName ?? undefined }]).map((b) => b.name ?? ""),
    babyGenders: (babies.get(row.id) ?? []).map((b) => b.gender ?? ""),
    photos: Boolean(consent?.photos),
  };
}

async function rowFor(token: string): Promise<Booking> {
  const row = await findByCancelToken(token);
  if (!row) throw new BookingError("not_found", fill(en.backdropPage.invalid, { phone: site.contact.phone }));
  return row;
}

export async function getBackdropView(token: string): Promise<BackdropView> {
  return viewOf(await rowFor(token));
}

/**
 * Saves the family's details; returns the booking (updated), its backdrops before, and whether anything for the
 * calendar event changed (the studio email + Outlook follow after the response).
 */
export async function saveBackdropsWithToken(token: string, input: PrepareInput): Promise<{ view: BackdropView; row: Booking; before: Looks; changed: boolean }> {
  let row = await rowFor(token);
  if (!canChangeBackdrop(row)) throw new BookingError("reschedule_closed", closedText());
  const setups = setupsOf(row.packageInclusions ?? []);
  if (input.picks.length > setups) throw new BookingError("invalid_request", `Pick up to ${setups}.`);
  const old = await viewOf(row);
  const props = input.props ? offeredProps(input.props) : undefined;
  if (props) {
    const wrong = checkFamilyProps({ count: props.length, saved: old.props.length, included: propsAllowed(setups), offer: old.extraLook, paid: old.paid });
    if (wrong) throw new BookingError("invalid_request", wrong);
  }
  const db = getDb();
  await saveBackdrops(row.id, input.picks, "family", props);
  let changed = old.picks.join() !== input.picks.join() || (props !== undefined && props.join() !== old.props.join());
  // props past the included ones are extra looks on their pay link (owner, Dec 15)
  if (props && (await syncExtraLooks(row, props.length, old.extraLook))) changed = true;
  if (input.home) {
    const line = formatAddress({ street: input.home.street.trim(), city: input.home.city.trim(), zip: old.home.zip });
    if (line !== row.locationAddress) {
      [row] = await db.update(bookings).set({ locationAddress: line, updatedAt: new Date() }).where(eq(bookings.id, row.id)).returning();
      changed = true;
    }
    const notes = input.home.accessNotes?.trim() ?? "";
    if (notes !== old.home.accessNotes) {
      await (notes
        ? db.insert(bookingAccess).values({ bookingId: row.id, notes }).onConflictDoUpdate({ target: bookingAccess.bookingId, set: { notes } })
        : db.delete(bookingAccess).where(eq(bookingAccess.bookingId, row.id)));
      changed = true;
    }
  }
  if (input.babyNames) {
    const names = old.babyNames.map((n, i) => input.babyNames![i]?.trim() ?? n);
    if (names.join("\n") !== old.babyNames.join("\n")) {
      await Promise.all(names.map((name, position) => db.update(bookingBabies).set({ name: name || null }).where(and(eq(bookingBabies.bookingId, row.id), eq(bookingBabies.position, position)))));
      [row] = await db.update(bookings).set({ babyName: names[0] || null, updatedAt: new Date() }).where(eq(bookings.id, row.id)).returning();
      // their OneDrive folder was named after the parent until now (brief 09): "Baby <name>" once it's in
      scheduleFolderName(row.id);
      changed = true;
    }
  }
  if (input.babyGenders && old.babyGenders.length && (await saveBabyGenders(row.id, old.babyGenders, input.babyGenders))) changed = true;
  if (input.photos !== undefined && input.photos !== old.photos) {
    const photosAt = input.photos ? new Date() : null;
    await db.insert(bookingConsents).values({ bookingId: row.id, photos: input.photos, photosAt }).onConflictDoUpdate({ target: bookingConsents.bookingId, set: { photos: input.photos, photosAt } });
    changed = true;
  }
  return { view: await viewOf(row), row, before: { picks: old.picks, props: old.props }, changed };
}

/**
 * The backdrops picked in Leads (owner, Dec 27: some families text them). Open after the family's page closes, the day
 * before; nothing is emailed. Returns whether they changed.
 */
export async function saveOwnerBackdrops(row: Booking, picks: string[]): Promise<boolean> {
  if (row.status === "cancelled") throw new BookingError("invalid_request", "This booking is cancelled.");
  const setups = setupsOf(row.packageInclusions ?? []);
  if (!setups) throw new BookingError("invalid_request", "This bundle has no backdrops.");
  if (picks.length > setups) throw new BookingError("invalid_request", `Pick up to ${setups}.`);
  const [old] = await backdropsFor([row.id]);
  if ((old?.picks ?? []).join() === picks.join()) return false;
  await saveBackdrops(row.id, picks, "admin");
  return true;
}

/** After a change: the studio email (backdrops or props changed), then the Outlook event rebuilt from the booking. Never throws. */
export async function afterBackdropChange(row: Booking, before: Looks, after: Looks): Promise<void> {
  if (before.picks.join() !== after.picks.join() || before.props.join() !== after.props.join()) {
    try {
      const look = extrasIn((await addonsFor([row.id])).get(row.id) ?? []).look;
      const mail = await internalBackdropEmail({ reference: row.bookingReference, parentName: row.parentName, email: row.email, phone: row.phone, bundleName: row.packageName, date: row.sessionDate, start: localTime(row.sessionStart, row.timezone), before, after, propsAllowed: propsAllowed(setupsOf(row.packageInclusions ?? [])), extraLookCents: look?.unitPriceCents });
      await sendEmail({ scope: "resend.internal", from: emailConfig().internalFrom, to: emailConfig().notify, subject: mail.subject, html: mail.html, text: mail.text, replyTo: row.email, idempotencyKey: `backdrop/${row.bookingReference}/${[...after.props, ...after.picks].join("+") || "none"}/${Date.now()}`, reference: row.bookingReference });
    } catch (err) {
      log.error("backdrop", "Studio email not sent", { reference: row.bookingReference, error: err as Error });
    }
  }
  await refreshCalendarEvent(row).catch((err) => log.error("backdrop", "Outlook event not updated", { reference: row.bookingReference, error: err as Error }));
}

/**
 * Rebuilds the Outlook event's description and location from the saved booking (same rows as when it was booked);
 * `withTitle` also its title (candid photos added or taken off in Leads: "+ Tiny Life" in it).
 */
export async function refreshCalendarEvent(row: Booking, withTitle = false): Promise<void> {
  if (!row.outlookEventId || row.status === "cancelled" || !isMicrosoftConfigured()) return;
  const d = await detailsFromRow(row);
  await updateCalendarEventBody(row.outlookEventId, eventBodyHtml(d), row.locationAddress, withTitle ? eventSubject(d) : undefined);
}
