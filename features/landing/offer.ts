"use client";

import en from "@/messages/en.json";
import { scheduleHref } from "@/config/booking";
import { useCatalog } from "@/components/providers/CatalogProvider";
import type { AppLocale } from "@/i18n/config";
import { localePath } from "@/i18n/path";
import { noticeLabel } from "@/lib/booking/reschedule-policy";
import { depositText, type SiteDeposit } from "@/lib/deposit/copy";
import { fill } from "@/lib/email/messages";
import { codeForBundle, computeQuote, formatMoney, shownBundles } from "@/lib/pricing/engine";
import type { AppliedCode, Bundle } from "@/lib/pricing/types";
import { trackSelectBundle } from "@/lib/tracking/client";
import type { TravelSettings } from "@/lib/travel/types";

/**
 * The "Check dates" path of the ad page and the home page (the same page): the bundles shown there (switched on in /admin,
 * cheapest first), the middle one that "Check dates" opens, and the price line ("From $199 · $50 holds your date,
 * refundable up to 48 hours before · Free travel within 30 miles of Miami Beach"). Every amount comes from /admin.
 * `query`: the incoming link's parameters (utm, ad ids), kept on every "Check dates". `code`: their discount code.
 */
export function useLandingOffer({
  noticeHours,
  travel,
  deposit,
  query = "",
  code = null,
  priceMessages = en.landing.price,
  noticeMessages = en.policy,
  locale = "en",
}: {
  noticeHours: number;
  travel: TravelSettings | null;
  deposit: SiteDeposit | null;
  query?: string;
  code?: AppliedCode | null;
  priceMessages?: typeof en.landing.price;
  noticeMessages?: Pick<typeof en.policy, "hour" | "hours">;
  locale?: AppLocale;
}) {
  const { bundles, today, available } = useCatalog();
  const priceOf = (b: Bundle) => computeQuote(b, today, codeForBundle(code, b.id)).finalCents;
  const notice = noticeLabel(noticeHours, noticeMessages);
  const shown = shownBundles(bundles, today);
  const featured = shown[Math.floor((shown.length - 1) / 2)] ?? bundles[0];
  const withQuery = (href: string) => (query ? `${href}&${query}` : href);
  // "Check dates": /book with the middle bundle checked and every bundle side by side to compare (?compare=1)
  const ctaHref = featured ? withQuery(`${scheduleHref(featured.id, null, locale)}&compare=1`) : `${localePath("/book", locale)}${query ? `?${query}` : ""}`;
  const onCta = (b: Bundle | undefined = featured) => {
    if (b) trackSelectBundle({ id: b.id, name: b.name, value: priceOf(b) / 100 });
  };
  const lowest = shown.length ? Math.min(...shown.map(priceOf)) : null;
  const priceLine = [
    lowest !== null ? fill(priceMessages.from, { price: formatMoney(lowest) }) : null,
    deposit ? fill(depositText(priceMessages.deposit, deposit), { notice }) : null,
    travel ? fill(priceMessages.travel, { miles: String(travel.freeMiles) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return { shown, withQuery, ctaHref, onCta, priceLine, notice, available };
}
