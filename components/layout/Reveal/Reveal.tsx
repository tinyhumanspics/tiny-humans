"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";
import styles from "./Reveal.module.css";
import { cn } from "@/lib/cn";

export const INTRO_DONE_EVENT = "tinyhumans:intro-done";

interface Props {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** Extra delay (ms) before this element starts drawing. */
  delay?: number;
  style?: CSSProperties;
  id?: string;
  /** Inside CSS columns: the same fade, but never on its own GPU layer (Safari doesn't paint those past the first column). */
  inColumns?: boolean;
}

/**
 * Entrance behavior:
 *  - When a page opens, whatever is on screen is chalk-drawn once
 *    (soft chalk wipe + chalk frames drawing their lines).
 *  - After that, elements fade in once as they scroll into view, and
 *    stay (brief 05: never fade out).
 *
 * Without JavaScript, or with reduced motion, content is simply visible.
 */
export default function Reveal({ children, as: Tag = "div", className, delay = 0, style, id, inColumns }: Props) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let io: IntersectionObserver | null = null;
    let firstCheck = true;
    el.dataset.reveal = "hidden";

    const start = () => {
      io = new IntersectionObserver(
        ([entry]) => {
          if (firstCheck) {
            // On screen as the page opens: draw it once. Otherwise: fade later.
            firstCheck = false;
            el.dataset.revealMode = entry.isIntersecting ? "draw" : "fade";
          }
          if (!entry.isIntersecting) return;
          el.dataset.reveal = "shown";
          io?.disconnect();
        },
        { threshold: 0, rootMargin: "-6% 0px -6% 0px" },
      );
      io.observe(el);
    };

    const onAnimationEnd = (e: AnimationEvent) => {
      if (e.target === el && el.dataset.reveal === "shown" && el.dataset.revealMode === "draw") el.dataset.reveal = "done";
    };
    el.addEventListener("animationend", onAnimationEnd);

    // Wait for the logo intro so nothing draws behind it.
    const introActive = document.documentElement.hasAttribute("data-intro");
    if (introActive) window.addEventListener(INTRO_DONE_EVENT, start, { once: true });
    else start();

    return () => {
      window.removeEventListener(INTRO_DONE_EVENT, start);
      el.removeEventListener("animationend", onAnimationEnd);
      io?.disconnect();
      delete el.dataset.reveal;
      delete el.dataset.revealMode;
    };
  }, []);

  return (
    <Tag
      ref={ref}
      id={id}
      className={cn(styles.reveal, inColumns && styles.inColumns, className)}
      style={{ ...style, ...(delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : null) }}
    >
      {children}
    </Tag>
  );
}
