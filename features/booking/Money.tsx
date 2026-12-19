import { moneyParts } from "@/lib/pricing/engine";
import styles from "./Money.module.css";

/**
 * A bundle price with the cents small and raised, "$314" + ".10", so "$314.10" never reads as a bigger number (owner,
 * Dec 18). Used on the bundle cards and the bundle list on /book.
 */
export default function Money({ cents }: { cents: number }) {
  const parts = moneyParts(cents);
  return (
    <>
      {parts.dollars}
      {parts.cents && <span className={styles.cents}>{parts.cents}</span>}
    </>
  );
}
