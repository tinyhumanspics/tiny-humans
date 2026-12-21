import type { Bundle } from "@/lib/pricing/types";
import { babyAgeOptions, currentAge } from "@/config/booking";
import type { PriceQuote } from "@/lib/pricing/engine";
import { formatMoney } from "@/lib/pricing/engine";
import type en from "@/messages/en.json";
import type { BookingBaby } from "./extra-babies";

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

/** Saved babies, or the form's drafts (gender "" = not picked). */
type BabyLike = Omit<BookingBaby, "gender"> & { gender?: BookingBaby["gender"] | "" };

/**
 * A stored age in the page's language: one of today's choices, or one picked before the new ranges (owner, Dec 19:
 * "2–6 weeks", "6 weeks – 3 months"), else as stored. "Newborn (0–2 weeks)" reads as today's "Newborn (1–2 weeks)".
 */
export function ageText(age: string, baby: typeof en.bookingFlow.details.baby): string {
  const at = (babyAgeOptions as readonly string[]).indexOf(currentAge(age));
  return at >= 0 ? baby.ageOptions[at] : ((baby.oldAges as Record<string, string>)[age] ?? age);
}

/** Baby names, genders and stored age values as the booking page shows them in the selected language. */
export function bookingBabiesLabel(babies: BabyLike[], messages: typeof en.bookingFlow.details): string {
  return babies
    .map((baby, index) => {
      const age = baby.age ? ageText(baby.age, messages.baby) : "";
      // a website request has no age yet: "Mia (Girl)", never "Mia (Girl, )"
      const about = [baby.gender ? messages.baby.genders[baby.gender] : "", age].filter(Boolean).join(", ");
      return `${baby.name?.trim() || fill(messages.baby.number, { number: String(index + 1) })}${about ? ` (${about})` : ""}`;
    })
    .join(", ");
}

/** Bundle savings and full-price baby add-ons as the booking page shows them in the selected language. */
export function bookingPricingRows(p: PriceQuote, bundle: Pick<Bundle, "offer">, messages: typeof en.bookingFlow.review): [string, string][] {
  const labels = messages.labels;
  const rows: [string, string][] = [];
  if (p.pricingType === "offer") {
    rows.push(
      [labels.regularPrice, formatMoney(p.regularCents)],
      [bundle.offer?.label?.trim() || p.offerLabel || labels.specialOffer, formatMoney(p.offerCents ?? p.finalCents)],
    );
  }
  if (p.pricingType === "discount") {
    rows.push(
      [labels.regularPrice, formatMoney(p.regularCents)],
      [labels.discountCode, p.discountCode ?? ""],
      [labels.discount, `-${formatMoney(p.discountCents)}`],
    );
  }
  rows.push([labels.bundleTotal, formatMoney(p.finalCents)]);
  p.addons.forEach((addon) => {
    const one = addon.quantity === 1;
    const label =
      addon.kind === "extra_person"
        ? one ? labels.extraPerson : labels.extraPeople
        : addon.kind === "extra_look"
          ? one ? labels.extraLook : labels.extraLooks
          : addon.kind === "extra_photo"
            ? one ? labels.addedPhoto : labels.addedPhotos
            : addon.kind === "bw_photo"
              ? one ? labels.bwPhoto : labels.bwPhotos
              : one ? labels.extraBaby : labels.extraBabies;
    rows.push([label, `${addon.quantity} × ${formatMoney(addon.unitPriceCents)} = ${formatMoney(addon.totalCents)}`]);
  });
  if (p.addonsCents > 0) rows.push([labels.sessionTotalBeforeTravel, formatMoney(p.totalCents)]);
  return rows;
}
