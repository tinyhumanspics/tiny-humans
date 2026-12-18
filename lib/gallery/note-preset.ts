import en from "@/messages/en.json";
import es from "@/messages/es.json";
import type { AppLocale } from "@/i18n/config";
import type { BookingBaby } from "@/lib/booking/extra-babies";
import { customerBabyNames } from "@/lib/email/customer-format";
import { emailMessages, fill } from "@/lib/email/messages";

const GALLERY = { en: en.gallery, es: es.gallery };

/**
 * The note on top of their finished gallery, written for the owner before delivery (owner, Dec 17: "I don't want to keep
 * typing"): the baby's name, a thank-you and a review ask, in the family's language. Once they left a review, it thanks
 * them for it instead. The owner can change it or clear it before delivering.
 */
export function finalNotePreset(locale: AppLocale, babies: BookingBaby[], reviewed: boolean): string {
  const m = GALLERY[locale] ?? GALLERY.en;
  const c = emailMessages(locale).confirmation;
  const baby = customerBabyNames(babies, locale) || (babies.length > 1 ? c.babyFallbackMany : c.babyFallback);
  return fill(reviewed ? m.notePresetReviewed : m.notePreset, { baby });
}
