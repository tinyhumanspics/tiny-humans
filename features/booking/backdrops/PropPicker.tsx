"use client";

import { PROPS, type PropId } from "@/config/props";
import ChalkDoodle, { type DoodleShape } from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import { cn } from "@/lib/cn";
import styles from "./BackdropPicker.module.css";

const DOODLES: Record<PropId, DoodleShape> = { nest: "basket", swing: "swing", bed: "bed" };

/**
 * The prop for each look after Cozy Wrap (owner, Dec 15: one per look, never several): taps work like the backdrops'
 * (room left: a tap adds; full: it swaps out the oldest; one look: a tap replaces; tapping a picked one removes it).
 */
export default function PropPicker({ max, value, onChange, label, names, what }: { max: number; value: string[]; onChange: (props: string[]) => void; label: string; names: Record<string, string>; what: Record<string, string> }) {
  const toggle = (id: string) => {
    if (value.includes(id)) return onChange(value.filter((x) => x !== id));
    onChange(value.length >= max ? [...value.slice(value.length - max + 1), id] : [...value, id]);
  };
  return (
    <div role="group" aria-label={label} className={cn(styles.grid, styles.propGrid)}>
      {PROPS.map((p) => {
        const on = value.includes(p);
        return (
          <button key={p} type="button" aria-pressed={on} className={cn(styles.item, on && styles.on)} onClick={() => toggle(p)}>
            <span className={cn(styles.swatch, styles.prop)} aria-hidden="true">
              <ChalkDoodle name={DOODLES[p]} size={40} color={on ? "var(--sun-yellow)" : "var(--chalk-white)"} strokeWidth={2.6} />
            </span>
            <span className={cn(styles.name, "chalk-soft")}>{names[p] ?? p}</span>
            <span className={cn(styles.what, "chalk-soft")}>{what[p] ?? p}</span>
          </button>
        );
      })}
    </div>
  );
}
