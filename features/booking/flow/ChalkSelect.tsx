"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import styles from "./Booking.module.css";

type Option = { value: string; label: string };

/**
 * A choice that opens as a chalk list under the field instead of the phone's own picker (owner, Dec 19: the baby's
 * age should open in the site's look). A select-only combobox: tap or Enter/Space/arrows to open, arrows to move,
 * Enter to choose, Escape to close; the `<label htmlFor={id}>` names it and focus() reaches it like a select.
 */
export default function ChalkSelect({
  id,
  label,
  placeholder,
  options,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  id: string;
  label: string;
  placeholder: string;
  options: readonly Option[];
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const chosen = options.findIndex((o) => o.value === value);

  // a tap opens on their age, or on nothing yet; the keyboard always lands on one (the first if none)
  const show = (at: number) => {
    setActive(at);
    setOpen(true);
  };
  const choose = (at: number) => {
    onChange(options[at].value);
    setOpen(false);
  };

  // A tap anywhere else closes it
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // Keep the open list and the highlighted age on screen
  useEffect(() => {
    if (!open) return;
    list.current?.scrollIntoView({ block: "nearest" });
    document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  const keys = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show(chosen >= 0 ? chosen : 0);
      }
      return;
    }
    const to: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 };
    if (e.key in to) {
      e.preventDefault();
      setActive(Math.max(0, Math.min(options.length - 1, to[e.key])));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (active >= 0) choose(active);
      else setOpen(false);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={box} className={styles.pick}>
      <button
        id={id}
        type="button"
        role="combobox"
        className={cn(styles.input, styles.pickButton)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        aria-required
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? setOpen(false) : show(chosen))}
        onKeyDown={keys}
      >
        <span className={chosen < 0 ? styles.pickPlaceholder : undefined}>{chosen >= 0 ? options[chosen].label : placeholder}</span>
      </button>
      <ul
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        className={styles.pickList}
        hidden={!open}
        // the field keeps focus while a finger or the mouse picks
        onMouseDown={(e) => e.preventDefault()}
      >
        {options.map((o, i) => (
          <li
            key={o.value}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === chosen}
            className={cn(styles.pickOption, i === active && styles.pickActive)}
            onMouseEnter={() => setActive(i)}
            onClick={() => choose(i)}
          >
            {o.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
