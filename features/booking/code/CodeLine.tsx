"use client";

import { useCatalog } from "@/components/providers/CatalogProvider";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import { cn } from "@/lib/cn";
import { codeFamilies, codeForBundle, computeQuote, formatMoney } from "@/lib/pricing/engine";
import type { AppliedCode, GoneCode } from "@/lib/pricing/types";
import styles from "./CodeLine.module.css";

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);

interface Props {
  code: AppliedCode | null;
  /** The ad's code, when all its spots are taken. */
  gone?: GoneCode;
  messages: { on: string; limit: string; gone?: string };
}

/**
 * "Your 15% off is already on: NEWYEAR15 / First 5 families only" for a family whose link carries a code (owner, Dec 25:
 * the ad page, the bundles and the first screen of /book). Nothing without a code, or when an offer already saves them
 * more. After the last spot, the ad page says it's all taken, so the regular prices are no surprise.
 */
export default function CodeLine({ code, gone, messages: m }: Props) {
  const { bundles, today } = useCatalog();
  if (gone && m.gone) {
    return (
      <p className={cn(styles.line, "chalk-soft")} data-code-line="gone">
        {fill(m.gone, { code: gone.code, n: String(gone.maxUses) })}
      </p>
    );
  }
  if (!code || !bundles.some((b) => computeQuote(b, today, codeForBundle(code, b.id)).pricingType === "discount")) return null;
  const off = code.type === "percent" ? `${code.value}%` : formatMoney(code.value);
  const families = codeFamilies(code);
  return (
    <p className={cn(styles.line, "chalk-soft")} data-code-line="on">
      <ChalkDoodle grain={false} name="star" size={20} color="var(--sun-yellow)" fill="var(--sun-yellow)" strokeWidth={2} className={styles.star} />
      <span>
        {fill(m.on, { code: code.code, off })}
        {families && <span className={styles.limit}>{fill(m.limit, { n: String(families) })}</span>}
      </span>
    </p>
  );
}
