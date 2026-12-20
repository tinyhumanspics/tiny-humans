import { site } from "@/config/site";
import type { AppLocale } from "@/i18n/config";
import { localePath } from "@/i18n/path";
import type { Booking } from "@/lib/db/schema";
import { emailMessages, fill } from "@/lib/email/messages";

/** Their gallery page, in their language (or the one asked for). */
export const galleryUrlFor = (row: Pick<Booking, "locale">, locale: AppLocale = row.locale) => `${site.url.replace(/\/$/, "")}${localePath("/gallery", locale)}`;

/**
 * "Text gallery and review" (owner, Dec 19): one text with their finished gallery and their review link, in their
 * language, from their card in Leads and their gallery screen.
 */
export function galleryAndReviewText(row: Pick<Booking, "parentName" | "babyName" | "locale">, review: string): string {
  const m = emailMessages(row.locale);
  return fill(m.galleryLink.withReview, { name: row.parentName.split(" ")[0], url: galleryUrlFor(row), baby: row.babyName?.trim() || m.confirmation.babyFallback, review });
}
