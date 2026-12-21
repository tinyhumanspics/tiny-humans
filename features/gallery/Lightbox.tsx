"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import { cn } from "@/lib/cn";
import styles from "./Gallery.module.css";

/**
 * A photo full screen (gallery and family link): "← All photos" back to the wall (owner, Dec 4), the photo with
 * arrows (keys and swipe too), and the actions under it (the heart, Save). On <body>, above the site's header.
 * `canSave`: long-press "Save to Photos" only on a paid family's finished photos. `paused`: a box is open on top
 * (Save to your phone), so the keys are its own. `caption`: right under the photo (its number, owner, Dec 18).
 * `bw`: they want it in black and white, so it shows that way (owner, Dec 20).
 */
export default function Lightbox({
  label,
  back,
  prev,
  next,
  index,
  count,
  src,
  canSave = false,
  paused = false,
  bw = false,
  foot,
  caption,
  onMove,
  onClose,
  children,
}: {
  label: string;
  back: string;
  prev: string;
  next: string;
  index: number;
  count: number;
  src: string;
  canSave?: boolean;
  paused?: boolean;
  bw?: boolean;
  foot?: string | null;
  caption?: string | null;
  onMove: (d: number) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const start = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // the latest handlers, so a re-render (a heart tap) doesn't move the focus back to "All photos"
  const act = useRef({ onMove, onClose, paused });
  useEffect(() => {
    act.current = { onMove, onClose, paused };
  });
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (act.current.paused) return;
      if (e.key === "Escape") act.current.onClose();
      if (e.key === "ArrowLeft") act.current.onMove(-1);
      if (e.key === "ArrowRight") act.current.onMove(1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);
  return createPortal(
    <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={label}>
      <div className={styles.lbBar}>
        <button ref={closeRef} type="button" className={styles.lbBack} onClick={onClose}>
          <ChalkDoodle name="arrowLeft" size={24} strokeWidth={3} grain={false} />
          <span>{back}</span>
        </button>
        <span className={styles.sp} />
        <span>{`${index + 1} / ${count}`}</span>
      </div>
      <div
        className={styles.lbStage}
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          if (start.current !== null && Math.abs(e.clientX - start.current) > 50) onMove(e.clientX < start.current ? 1 : -1);
          start.current = null;
        }}
      >
        <button type="button" className={cn(styles.lbNav, styles.lbPrev)} aria-label={prev} onClick={() => onMove(-1)}>
          <ChalkDoodle name="arrowLeft" size={26} strokeWidth={3} />
        </button>
        <figure className={styles.lbFig}>
          {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL */}
          <img src={src} alt="" className={cn(styles.lbImg, canSave && styles.canSave, bw && styles.bwPhoto)} onContextMenu={canSave ? undefined : (e) => e.preventDefault()} draggable={canSave} />
          {caption && <figcaption className={styles.lbRef}>{caption}</figcaption>}
        </figure>
        <button type="button" className={cn(styles.lbNav, styles.lbNext)} aria-label={next} onClick={() => onMove(1)}>
          <ChalkDoodle name="arrowRight" size={26} strokeWidth={3} />
        </button>
      </div>
      {/* under the photo: the actions (owner, Dec 4), with previous / next beside them on phones */}
      <div className={styles.lbBottom}>
        <button type="button" className={cn(styles.icon, styles.lbStep)} aria-label={prev} onClick={() => onMove(-1)}>
          <ChalkDoodle name="arrowLeft" size={24} strokeWidth={3} grain={false} />
        </button>
        {children}
        <button type="button" className={cn(styles.icon, styles.lbStep)} aria-label={next} onClick={() => onMove(1)}>
          <ChalkDoodle name="arrowRight" size={24} strokeWidth={3} grain={false} />
        </button>
      </div>
      {foot ? <p className={styles.lbFoot}>{foot}</p> : <span className={styles.lbFoot} />}
    </div>,
    document.body,
  );
}
