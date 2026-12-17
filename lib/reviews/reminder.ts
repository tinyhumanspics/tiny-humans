import "server-only";
import { and, eq, gt, lte, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { site } from "@/config/site";
import { getDb, isDatabaseConfigured } from "@/lib/db/client";
import { bookingEmails, bookings, reviews } from "@/lib/db/schema";
import { EmailSendError, emailConfig, sendEmail } from "@/lib/email/resend";
import { reviewReminderEmail } from "@/lib/email";
import { reviewLinkPath } from "@/lib/payments/link";
import { getSiteSettings } from "@/lib/settings/server";
import { AFTER_KINDS } from "@/lib/booking/after-session";
import { log } from "@/lib/log";
import { reportFailure } from "@/lib/monitoring/report";
import { reviewReminderWindow } from "./asks";

/** The booking_emails row of "A tiny favor?": one per booking and session time, so it never goes out twice. */
export const REVIEW_REMINDER_KIND = "review_reminder";


/**
 * The daily check (from the reminders cron): "A tiny favor?" once to each family whose gallery email went out 7–10 days
 * ago (reviewReminderWindow) and who hasn't left a review. A failed send is tried again the next day. Returns booking references only.
 * Never throws.
 */
export async function sweepReviewReminders(now = new Date(), dryRun = false): Promise<{ sent: string[]; failed: string[] }> {
  const out = { sent: [] as string[], failed: [] as string[] };
  if (!isDatabaseConfigured()) return out;
  const db = getDb();
  try {
    const earlier = alias(bookingEmails, "earlier_reminder");
    const window = reviewReminderWindow(now);
    const due = await db
      .selectDistinctOn([bookings.id], { b: bookings })
      .from(bookingEmails)
      .innerJoin(bookings, eq(bookings.id, bookingEmails.bookingId))
      .where(
        and(
          eq(bookingEmails.kind, AFTER_KINDS.gallery),
          eq(bookingEmails.status, "sent"),
          lte(bookingEmails.sentAt, window.upTo),
          gt(bookingEmails.sentAt, window.after),
          ne(bookings.status, "cancelled"),
          notExists(db.select({ x: sql`1` }).from(reviews).where(eq(reviews.bookingId, bookings.id))),
          notExists(db.select({ x: sql`1` }).from(earlier).where(and(eq(earlier.bookingId, bookings.id), eq(earlier.kind, REVIEW_REMINDER_KIND), ne(earlier.status, "failed")))),
        ),
      )
      .limit(50);
    if (dryRun) return { ...out, sent: due.map(({ b }) => b.bookingReference) };
    const themeId = due.length ? await getSiteSettings().then((s) => s.themeId).catch(() => "default") : "default";
    for (const { b } of due) {
      const path = reviewLinkPath(b.bookingReference, b.locale);
      if (!path) break; // no signing secret: no link to send
      // claim it (a new row, or a failed one), so two runs at once never send it twice
      const [claimed] = await db
        .insert(bookingEmails)
        .values({ bookingId: b.id, kind: REVIEW_REMINDER_KIND, sessionStart: b.sessionStart })
        .onConflictDoUpdate({
          target: [bookingEmails.bookingId, bookingEmails.kind, bookingEmails.sessionStart],
          set: { status: "sending", attempts: sql`${bookingEmails.attempts} + 1`, error: null, updatedAt: now },
          setWhere: sql`${bookingEmails.status} = 'failed'`,
        })
        .returning({ id: bookingEmails.id, attempts: bookingEmails.attempts });
      if (!claimed) continue;
      try {
        const mail = await reviewReminderEmail({ themeId, parentName: b.parentName, babyName: b.babyName, reviewUrl: `${site.url.replace(/\/$/, "")}${path}`, locale: b.locale });
        const { id: resendId } = await sendEmail({
          scope: `resend.${REVIEW_REMINDER_KIND}`,
          to: b.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          attachments: mail.attachments,
          replyTo: emailConfig().notify,
          idempotencyKey: `${REVIEW_REMINDER_KIND}/${b.bookingReference}/${claimed.id}/${claimed.attempts}`,
          reference: b.bookingReference,
        });
        await db.update(bookingEmails).set({ status: "sent", resendId, sentAt: new Date(), updatedAt: new Date() }).where(eq(bookingEmails.id, claimed.id));
        out.sent.push(b.bookingReference);
      } catch (err) {
        const code = (err instanceof EmailSendError ? err.code : "send_failed").slice(0, 120);
        await db.update(bookingEmails).set({ status: "failed", error: code, updatedAt: new Date() }).where(eq(bookingEmails.id, claimed.id)).catch(() => undefined);
        log.error("reviews", "Review reminder not sent", { reference: b.bookingReference, code, error: err instanceof EmailSendError ? undefined : (err as Error) });
        await reportFailure("email", "A review reminder email wasn't sent (tried again tomorrow).", { severity: "error", ref: b.bookingReference });
        out.failed.push(b.bookingReference);
      }
    }
  } catch (err) {
    log.error("reviews", "Review reminder check failed", { error: err as Error });
    await reportFailure("cron", "The review reminder check failed");
  }
  return out;
}
