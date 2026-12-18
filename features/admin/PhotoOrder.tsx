"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

interface Photo {
  id: string;
  name: string;
}

/** A finger has to stay still this long before a photo lifts, so a swipe still scrolls the page. */
const HOLD_MS = 350;
/** Moving more than this before it lifts is a scroll (finger) or the start of a drag (mouse). */
const SLOP_PX = 8;
/** Near the top or bottom of the screen while dragging, the page scrolls by itself. */
const EDGE_PX = 72;

/**
 * "3 · Deliver": the finished photos in the order their gallery shows them (owner, Dec 17: "let me move the pictures
 * around, drag and drop next to each other"). Tap a photo for the cover. Drag one to move it: on a phone, press and hold
 * first. Shift + an arrow key moves the focused photo. Each move is saved as soon as the photo is let go.
 */
export default function PhotoOrder({
  photos,
  cover,
  disabled,
  onCover,
  onOrder,
}: {
  photos: Photo[];
  cover: string | null;
  disabled: boolean;
  onCover: (id: string) => void;
  onOrder: (ids: string[]) => void;
}) {
  const [list, setList] = useState(photos);
  const [lifted, setLifted] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const gesture = useRef<{ id: string; x: number; y: number; touch: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const dragging = useRef<string | null>(null);
  const moved = useRef(false);
  const lastY = useRef(0);
  const skipClick = useRef(false);
  const listNow = useRef(list);
  useEffect(() => {
    listNow.current = list;
  }, [list]);

  // the saved order (another device, a new photo exported) unless a photo is in the air
  useEffect(() => {
    if (!dragging.current) setList(photos);
  }, [photos]);

  const moveTo = useCallback((id: string, to: number) => {
    setList((now) => {
      const from = now.findIndex((p) => p.id === id);
      if (from < 0 || to < 0 || to >= now.length || from === to) return now;
      const next = [...now];
      const [p] = next.splice(from, 1);
      next.splice(to, 0, p);
      moved.current = true;
      listNow.current = next;
      return next;
    });
  }, []);

  const lift = useCallback((id: string) => {
    dragging.current = id;
    moved.current = false;
    setLifted(id);
    navigator.vibrate?.(10);
  }, []);

  useEffect(() => {
    if (!lifted) return;
    // the page scrolls by itself near the top or bottom of the screen
    let frame = 0;
    const edge = () => {
      const y = lastY.current;
      if (y < EDGE_PX) window.scrollBy(0, -10);
      else if (y > window.innerHeight - EDGE_PX) window.scrollBy(0, 10);
      frame = requestAnimationFrame(edge);
    };
    frame = requestAnimationFrame(edge);
    return () => cancelAnimationFrame(frame);
  }, [lifted]);

  // the listeners stay put; they save with the newest onOrder
  const save = useRef(onOrder);
  useEffect(() => {
    save.current = onOrder;
  }, [onOrder]);

  // A mouse moves a photo with pointer events. A finger moves it with touch events: they keep coming while the photo
  // is held, and cancelling them keeps the page from scrolling (it would take the pointer over for that).
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const at = (x: number, y: number, touch: boolean, e?: Event) => {
      const g = gesture.current;
      if (!g || g.touch !== touch) return;
      lastY.current = y;
      if (!dragging.current) {
        if (Math.hypot(x - g.x, y - g.y) <= SLOP_PX) return;
        if (touch) {
          // a swipe before the photo lifted: the page scrolls, nothing moves
          clearTimeout(g.timer);
          gesture.current = null;
          return;
        }
        lift(g.id);
      }
      e?.preventDefault();
      const over = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-photo]");
      const to = over ? listNow.current.findIndex((p) => p.id === over.dataset.photo) : -1;
      if (to >= 0) moveTo(dragging.current!, to);
    };
    const end = () => {
      const g = gesture.current;
      if (g) clearTimeout(g.timer);
      gesture.current = null;
      if (!dragging.current) return;
      dragging.current = null;
      setLifted(null);
      skipClick.current = true;
      if (moved.current) save.current(listNow.current.map((p) => p.id));
    };
    const pointerMove = (e: PointerEvent) => at(e.clientX, e.clientY, false);
    const pointerEnd = (e: PointerEvent) => {
      if (e.pointerType === "mouse") end();
      // the page took a finger over for scrolling before the photo lifted
      else if (e.type === "pointercancel" && !dragging.current && gesture.current) {
        clearTimeout(gesture.current.timer);
        gesture.current = null;
      }
    };
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) at(e.touches[0].clientX, e.touches[0].clientY, true, e);
    };
    window.addEventListener("pointermove", pointerMove);
    window.addEventListener("pointerup", pointerEnd);
    window.addEventListener("pointercancel", pointerEnd);
    el.addEventListener("touchmove", touchMove, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("pointermove", pointerMove);
      window.removeEventListener("pointerup", pointerEnd);
      window.removeEventListener("pointercancel", pointerEnd);
      el.removeEventListener("touchmove", touchMove);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [lift, moveTo]);

  const down = (e: ReactPointerEvent, id: string) => {
    if (disabled || e.button !== 0) return;
    skipClick.current = false;
    const touch = e.pointerType !== "mouse";
    gesture.current = { id, x: e.clientX, y: e.clientY, touch };
    lastY.current = e.clientY;
    if (touch) gesture.current.timer = setTimeout(() => gesture.current?.id === id && lift(id), HOLD_MS);
  };

  const keys = (e: KeyboardEvent, id: string, at: number) => {
    if (disabled || !e.shiftKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const to = at + (e.key === "ArrowLeft" ? -1 : 1);
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    next.splice(to, 0, next.splice(at, 1)[0]);
    setList(next);
    onOrder(next.map((p) => p.id));
    // keep the focus on the photo that moved
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLButtonElement>(`[data-photo="${CSS.escape(id)}"] button`)?.focus());
  };

  return (
    <ol ref={listRef} className={styles.orderList} aria-label="Their photos, in order">
      {list.map((p, i) => (
        <li key={p.id} data-photo={p.id} className={cn(styles.orderItem, lifted === p.id && styles.orderLifted)}>
          <button
            type="button"
            className={cn(styles.coverPick, cover === p.id && styles.coverPicked)}
            aria-pressed={cover === p.id}
            aria-label={`Photo ${i + 1}: use ${p.name} as the cover`}
            aria-describedby="photo-order-help"
            disabled={disabled}
            onPointerDown={(e) => down(e, p.id)}
            onKeyDown={(e) => keys(e, p.id, i)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (skipClick.current) skipClick.current = false;
              else onCover(p.id);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a private OneDrive thumbnail, owner only */}
            <img className={styles.orderThumb} src={`/api/admin/client-gallery/photo/${encodeURIComponent(p.id)}`} alt="" loading="lazy" draggable={false} />
            <span className={styles.orderNum} aria-hidden="true">{i + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
