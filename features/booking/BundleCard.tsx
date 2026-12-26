"use client";

import type { AppliedCode, Bundle } from "@/lib/pricing/types";
import type { AppLocale } from "@/i18n/config";
import type en from "@/messages/en.json";
import { activeBadge, codeFamilies, codeForBundle, computeQuote, formatMoney, toCents } from "@/lib/pricing/engine";
import { formatLongDate } from "@/lib/booking/dates";
import { useCatalog } from "@/components/providers/CatalogProvider";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { trackSelectBundle } from "@/lib/tracking/client";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import Reveal from "@/components/layout/Reveal/Reveal";
import BoardDoodles from "@/components/chalk/BoardDoodles/BoardDoodles";
import { useSiteSettings } from "@/components/providers/SiteSettingsProvider";
import { featuresWithLooks, featuresWithPhotos, looksOf } from "@/lib/pricing/looks";
import BundleLooks from "./BundleLooks";
import Money from "./Money";
import styles from "./BundleCard.module.css";
import { cn } from "@/lib/cn";

interface Props {
  bundle: Bundle;
  index: number;
  messages: typeof en.bundlesPage.card;
  locale: AppLocale;
  /** The button: "Check dates" (brief 05b), going to /book with this bundle picked. */
  cta: string;
  href: string;
  /** The family's discount code (owner, Dec 25): its price shows like an offer's, whichever saves more. */
  code: AppliedCode | null;
  /** 2 when the cards sit directly under the page's main heading (the /bundles page). */
  headingLevel?: 2 | 3;
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

/** A package box drawn on the board. Every word inside is chalk. */
export default function BundleCard({ bundle, index, messages, locale, cta, href, code, headingLevel = 3 }: Props) {
  const Name = headingLevel === 2 ? "h2" : "h3";
  const { theme } = useSiteSettings();
  const { today, depositFor } = useCatalog();
  const deposit = depositFor(bundle.id);
  // date-based only: the offer shows while enabled and today is on/before its end date
  const quote = computeQuote(bundle, today, codeForBundle(code, bundle.id));
  const offer =
    quote.pricingType === "discount" && code
      ? { label: code.code, cents: quote.finalCents, endsOn: code.expiresOn, families: codeFamilies(code) }
      : quote.pricingType === "offer"
        ? { label: quote.offerLabel ?? "", cents: quote.finalCents, endsOn: quote.offerEndsOn, families: null }
        : null;
  const doodle = theme.decorations.cards[index % 3];
  const badge = activeBadge(bundle, today);
  const featured = Boolean(badge);
  const titleId = `bundle-${bundle.id}`;
  // what the bundle includes, look by look (owner, Nov 24): it replaces the "2 setups" line
  const looks = looksOf(bundle.description);
  return (
    <Reveal delay={index * 120} className={styles.revealWrap}>
    <BoardDoodles area="card" only={index} />
    <article className={cn(styles.card, featured ? styles.featured : "", offer ? styles.hasOffer : "")} aria-labelledby={titleId} data-index={index}>
      {offer && (
        <p className={cn(styles.offerSticker, quote.pricingType === "discount" && styles.codeSticker)} aria-hidden="true">
          <span>{offer.label}</span>
        </p>
      )}
      <ChalkBox className={styles.box} seed={40 + index * 7} wobble={3.4} strokeWidth={2.8}>
        <ChalkDoodle name={doodle} size={34} color={index === 1 ? "var(--accent-2)" : "var(--accent)"} className={styles.doodle} />
        <div className={cn(styles.content, "chalk")}>
          {badge ? (
            <p className={styles.badge}>
              <ChalkDoodle grain={false} name="heart" size={22} color="var(--cloud-blue)" fill="var(--cloud-blue)" strokeWidth={2} />
              {badge}
            </p>
          ) : (
            // side by side, every card keeps the label's line, so the names and prices line up (owner, Nov 29)
            <p className={cn(styles.badge, styles.badgeSpace)} aria-hidden="true">&nbsp;</p>
          )}
          <Name id={titleId} className={styles.name}>{bundle.name}</Name>
          {offer ? (
            <>
              <p className={styles.price}>
                <span className="visually-hidden">{fill(messages.offerPrice, { offer: offer.label, regular: formatMoney(toCents(bundle.price)), price: formatMoney(offer.cents) })}</span>
                <s className={styles.wasPrice} aria-hidden="true"><Money cents={toCents(bundle.price)} /></s>{" "}
                <span className={styles.offerPrice} aria-hidden="true"><Money cents={offer.cents} /></span>
              </p>
              {offer.families && <p className={styles.offerEnds}>{fill(messages.firstFamilies, { n: String(offer.families) })}</p>}
              {offer.endsOn && <p className={styles.offerEnds}>{fill(messages.offerEnds, { date: formatLongDate(offer.endsOn, locale).replace(/^[^,]+, /, "") })}</p>}
            </>
          ) : (
            <p className={styles.price}>
              <span className="visually-hidden">{fill(messages.regularPrice, { price: formatMoney(toCents(bundle.price)) })}</span>
              <span aria-hidden="true"><Money cents={toCents(bundle.price)} /></span>
            </p>
          )}
          <ChalkDoodle grain={false} name="underline" size={120} color="var(--sun-yellow)" strokeWidth={3} className={styles.priceLine} />
          {deposit ? <p className={styles.deposit}>{fill(messages.deposit, { deposit: formatMoney(deposit) })}</p> : null}
          <ul className={styles.features}>
            {featuresWithLooks(featuresWithPhotos(bundle.features, bundle.photos), looks, "drop").map((f, fi) => (
              <li key={`${fi}-${f}`}>
                <ChalkDoodle grain={false} name="check" size={24} color="var(--sun-yellow)" strokeWidth={4.6} className={styles.check} />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          {looks && <BundleLooks looks={looks} />}
          <p className={styles.location}>
            <ChalkDoodle grain={false} name="house" size={24} color="var(--cloud-blue)" strokeWidth={3.6} />
            <span>{bundle.locationNote}</span>
          </p>
        </div>
        <ChalkButton
          variant={featured ? "solid" : "outline"}
          href={href}
          onClick={() => {
            trackSelectBundle({ id: bundle.id, name: bundle.name, value: (offer?.cents ?? toCents(bundle.price)) / 100 });
          }}
          className={styles.cta}
          seed={60 + index}
          aria-describedby={titleId}
        >
          {cta}
        </ChalkButton>
      </ChalkBox>
    </article>
    </Reveal>
  );
}
