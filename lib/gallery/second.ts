import "server-only";
import { and, eq } from "drizzle-orm";
import type { AppLocale } from "@/i18n/config";
import { balanceDueCents } from "@/lib/booking/after-session";
import { getDb } from "@/lib/db/client";
import { galleries, type Booking, type GalleryRow } from "@/lib/db/schema";
import { extrasReadyEmail, galleryClosingEmail, galleryDeliveredEmail, sneakPeekEmail } from "@/lib/email";
import { EmailSendError, emailConfig, sendEmail } from "@/lib/email/resend";
import { log } from "@/lib/log";
import { extrasOfferFor } from "@/lib/photo-extras/server";
import { getSiteSettings } from "@/lib/settings/server";
import { asParent, limitFor, paidUp } from "./family";
import { galleryUrlFor } from "./link-text";
import { firstNameOf, hasSecond, isSplit } from "./parents";

/**
 * The second parent's own copy of each gallery email (owner, Dec 27): their name, their address, what they choose. Never
 * the pay button, the review or the release (those go to who booked), and nothing about the appointment, the address or
 * the phone. `closing`: the day it closes, already written out.
 */
export type SecondEmail = { kind: "peek" | "gallery" | "extras" | "raw"; locale?: AppLocale } | { kind: "closing"; date: string };

/**
 * Sends it when the gallery has a second parent. It never throws and never holds up the first parent's email: a
 * failure is saved on the gallery (their screen shows it, with a button to try again). False = not sent.
 */
export async function emailSecond(row: Booking, g: GalleryRow, what: SecondEmail): Promise<boolean> {
  if (!hasSecond(g)) return false;
  const db = getDb();
  // only while it's still the same person (the owner may have changed or removed them)
  const save = (set: Partial<GalleryRow>) => db.update(galleries).set(set).where(and(eq(galleries.id, g.id), eq(galleries.secondEmail, g.secondEmail)));
  try {
    const to = asParent(row, g, "second");
    const mail = await build(to, row, g, what);
    await sendEmail({
      scope: `resend.gallery_second_${what.kind}`,
      to: to.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.attachments,
      replyTo: emailConfig().notify,
      idempotencyKey: `gallery-second/${what.kind}/${g.id}/${Date.now()}`,
      reference: row.bookingReference,
    });
    await save({ secondEmailedAt: new Date(), secondEmailError: null });
    return true;
  } catch (err) {
    const code = (err instanceof EmailSendError ? err.code : "send_failed").slice(0, 120);
    log.error("gallery", "The second parent's email wasn't sent", { reference: row.bookingReference, kind: what.kind, code, error: err instanceof EmailSendError ? undefined : (err as Error) });
    await save({ secondEmailError: code }).catch(() => undefined);
    return false;
  }
}

async function build(to: Booking, row: Booking, g: GalleryRow, what: SecondEmail) {
  const locale = ("locale" in what && what.locale) || row.locale;
  const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
  const galleryUrl = galleryUrlFor(row, locale);
  const details = { reference: row.bookingReference, parentName: to.parentName, babyName: row.babyName, bundleName: row.packageName };
  if (what.kind === "extras" || what.kind === "raw") return extrasReadyEmail({ kind: what.kind, parentName: to.parentName, galleryUrl, themeId, locale });
  if (what.kind === "closing") return galleryClosingEmail({ parentName: to.parentName, date: what.date, galleryUrl, pay: null, themeId, locale });
  const extras = (await extrasOfferFor({ ...row, locale }, what.kind === "gallery", "second").catch(() => null)) ?? undefined;
  if (what.kind === "gallery") return galleryDeliveredEmail(details, { themeId, galleryUrl, pay: null, extras, locale });
  const [mine, paid] = await Promise.all([limitFor(row, g, "second"), paidUp(row)]);
  return sneakPeekEmail(details, {
    themeId,
    galleryUrl,
    favorites: String(mine.total),
    amountCents: await balanceDueCents(row),
    paid,
    payFirst: g.payFirst,
    extras,
    two: { ...(await twoFor(row, g, "first")), second: true },
    locale,
  });
}

/** What the sneak peek email says about the other parent (`about`): one list, or how many each chooses. */
export async function twoFor(row: Booking, g: GalleryRow, about: "first" | "second"): Promise<{ other: string; theirs: string | null }> {
  const other = firstNameOf(asParent(row, g, about).parentName);
  return { other, theirs: isSplit(g) ? String((await limitFor(row, g, about)).total) : null };
}
