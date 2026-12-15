import type { Bundle } from "@/lib/pricing/types";
import { babyAgeOptions } from "@/config/booking";
import type { PriceQuote } from "@/lib/pricing/engine";
import { formatMoney } from "@/lib/pricing/engine";
import type en from "@/messages/en.json";
import type { BookingBaby } from "./extra-babies";

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

/** Saved babies, or the form's drafts (gender "" = not picked). */
type BabyLike = Omit<BookingBaby, "gender"> & { gender?: BookingBaby["gender"] | "" };

/** Baby names, genders and stored age values as the booking page shows them in the selected language. */
export function bookingBabiesLabel(babies: BabyLike[], messages: typeof en.bookingFlow.details): string {
  return babies
    .map((baby, index) => {
      const ageIndex = babyAgeOptions.indexOf(baby.age as (typeof babyAgeOptions)[number]);
      const age = ageIndex >= 0 ? messages.baby.ageOptions[ageIndex] : baby.age;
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
            : one ? labels.extraBaby : labels.extraBabies;
    rows.push([label, `${addon.quantity} × ${formatMoney(addon.unitPriceCents)} = ${formatMoney(addon.totalCents)}`]);
  });
  if (p.addonsCents > 0) rows.push([labels.sessionTotalBeforeTravel, formatMoney(p.totalCents)]);
  return rows;
}
