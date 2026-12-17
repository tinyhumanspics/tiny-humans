import type { Bundle } from "@/lib/pricing/types";
import { activeOffer, formatMoney, toCents } from "@/lib/pricing/engine";
import styles from "./RequestFlow.module.css";

/**
 * A bundle's price on /book: during an offer the regular price crossed out, then today's (owner, Dec 17: "so they know
 * we have a discount going on", like the bundles page). Read out as "was $549, now $494".
 */
export default function BundlePrice({ bundle, today, label }: { bundle: Bundle; today: string; label: string }) {
  const regular = formatMoney(toCents(bundle.price));
  const offer = activeOffer(bundle, today);
  if (!offer) return <>{regular}</>;
  const now = formatMoney(offer.cents);
  return (
    <>
      <span className="visually-hidden">{label.replace("{regular}", regular).replace("{price}", now)}</span>
      <s className={styles.wasPrice} aria-hidden="true">
        {regular}
      </s>{" "}
      <span aria-hidden="true">{now}</span>
    </>
  );
}
