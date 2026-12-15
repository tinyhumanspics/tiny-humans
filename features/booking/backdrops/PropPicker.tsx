"use client";

import { useState } from "react";
import { PROPS, type PropId } from "@/config/props";
import ChalkDoodle, { type DoodleShape } from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import { formatMoney } from "@/lib/pricing/engine";
import type { LookOffer } from "@/lib/booking/extras-lines";
import type en from "@/messages/en.json";
import styles from "./BackdropPicker.module.css";

const DOODLES: Record<PropId, DoodleShape> = { nest: "basket", swing: "swing", bed: "bed" };

type PropsText = typeof en.bookingFlow.details.props;

/**
 * The prop for each look after Cozy Wrap (owner, Dec 15: one per look, never several): taps work like the backdrops'
 * (room left: a tap adds; full: it swaps out the oldest; one look: a tap replaces; tapping a picked one removes it).
 * With an extra-look offer (owner, Dec 15), a tap past the included props asks first: add it as an extra look (+$75,
 * with 3 more photos) or use it instead of the oldest.
 */
export default function PropPicker({ max, value, onChange, label, text, extra }: { max: number; value: string[]; onChange: (props: string[]) => void; label: string; text: PropsText; extra?: LookOffer | null }) {
  const [asking, setAsking] = useState<string | null>(null);
  const names: Record<string, string> = text.names;
  const offer = extra && extra.max > 0 ? extra : null;
  const most = offer ? max + offer.max : max;
  // full: the oldest pick makes room
  const swapped = (id: string) => [...value.slice(1), id];
  const toggle = (id: string) => {
    setAsking(null);
    if (value.includes(id)) return onChange(value.filter((x) => x !== id));
    if (value.length < max) return onChange([...value, id]);
    if (offer && value.length < most) return setAsking(id);
    onChange(swapped(id));
  };
  const price = offer ? formatMoney(offer.priceCents) : "";
  const extras = offer ? Math.max(0, value.length - max) : 0;
  return (
    <>
      <div role="group" aria-label={label} className={cn(styles.grid, styles.propGrid)}>
        {PROPS.map((p) => {
          const on = value.includes(p);
          return (
            <button key={p} type="button" aria-pressed={on} className={cn(styles.item, on && styles.on, asking === p && styles.asking)} onClick={() => toggle(p)}>
              <span className={cn(styles.swatch, styles.prop)} aria-hidden="true">
                <ChalkDoodle name={DOODLES[p]} size={40} color={on || asking === p ? "var(--sun-yellow)" : "var(--chalk-white)"} strokeWidth={2.6} />
              </span>
              <span className={cn(styles.name, "chalk-soft")}>{names[p] ?? p}</span>
              <span className={cn(styles.what, "chalk-soft")}>{text.what[p as PropId] ?? p}</span>
            </button>
          );
        })}
      </div>
      {offer && asking && (
        <div role="alertdialog" aria-labelledby="prop-extra-ask" aria-describedby="prop-extra-what" className={styles.extraAsk}>
          <p id="prop-extra-ask" className={cn(styles.extraTitle, "chalk")}>{fill(text.extraAsk, { name: names[asking] ?? asking })}</p>
          <p id="prop-extra-what" className={cn(styles.extraText, "chalk-soft")}>{fill(text.extraWhat, { price, photos: String(offer.photos) })}</p>
          <div className={styles.extraActions}>
            <ChalkButton variant="solid" seed={131} onClick={() => (onChange([...value, asking]), setAsking(null))}>{text.extraYes}</ChalkButton>
            <ChalkButton variant="outline" seed={132} onClick={() => (onChange(swapped(asking)), setAsking(null))}>{fill(text.extraSwap, { name: names[value[0]] ?? "" })}</ChalkButton>
            <button type="button" className={cn(styles.extraCancel, "chalk-soft")} onClick={() => setAsking(null)}>{text.extraCancel}</button>
          </div>
        </div>
      )}
      {offer && !asking && (extras > 0 ? (
        <p className={cn(styles.extraLine, "chalk")}>{fill(text.extraLine, { count: String(extras), price: formatMoney(extras * offer.priceCents), photos: String(extras * offer.photos) })}</p>
      ) : value.length >= max ? (
        <p className={cn(styles.extraHint, "chalk-soft")}>{fill(text.extraHint, { price, photos: String(offer.photos) })}</p>
      ) : null)}
    </>
  );
}
