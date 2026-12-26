import type { Bundle } from "@/lib/pricing/types";
import { computeQuote, formatMoney, type CodeTerms } from "@/lib/pricing/engine";
import Money from "@/features/booking/Money";
import styles from "./RequestFlow.module.css";

/**
 * A bundle's price on /book: during an offer the regular price crossed out, then today's (owner, Dec 17: "so they know
 * we have a discount going on", like the bundles page), and the same with their code. Read out as "was $549, now
 * $494.10"; the cents show small.
 */
export default function BundlePrice({ bundle, today, label, code }: { bundle: Bundle; today: string; label: string; code: CodeTerms | null }) {
  const { regularCents, finalCents } = computeQuote(bundle, today, code);
  if (finalCents === regularCents) return <Money cents={regularCents} />;
  return (
    <>
      <span className="visually-hidden">{label.replace("{regular}", formatMoney(regularCents)).replace("{price}", formatMoney(finalCents))}</span>
      <s className={styles.wasPrice} aria-hidden="true">
        <Money cents={regularCents} />
      </s>{" "}
      <span aria-hidden="true"><Money cents={finalCents} /></span>
    </>
  );
}
