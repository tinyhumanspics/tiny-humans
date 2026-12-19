"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import { LANES, type GalleryBoard } from "@/lib/gallery/board-types";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

/** On each lane's row, what tapping leads to (the family's screen opens on it). */
const GO: Partial<Record<(typeof LANES)[number]["id"], string>> = { peek: "Send", ready: "Deliver" };

/**
 * /admin → Families → Galleries (owner, Dec 19: "one list of every gallery, sorted by what's next"): the lanes from
 * Send the sneak peek to Closed, each family a row that opens their gallery. Someone he added sees only theirs to edit.
 */
export default function GalleriesPanel({ api, helper }: { api: AdminApi; helper: boolean }) {
  const [board, setBoard] = useState<GalleryBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.galleryBoard().then(setBoard, (e: unknown) => setError(e instanceof Error ? e.message : "Couldn't load the galleries."));
  }, [api]);

  if (error) return <p className={cn(styles.error, "chalk-soft")} role="alert">{error}</p>;
  if (!board) return <p className={cn(styles.hintSmall, "chalk-soft")}>Loading the galleries…</p>;
  if (!board.ready) return <p className={cn(styles.hintSmall, "chalk-soft")}>Galleries need the database.</p>;
  const lanes = LANES.map((l) => ({ ...l, items: board.items.filter((i) => i.lane === l.id) })).filter((l) => l.items.length);
  return (
    <section className={styles.section} aria-label="Galleries">
      <p className={cn(styles.muted, "chalk-soft")}>
        {helper ? "The families you edit. Tap one to open their gallery." : "Every family's gallery, sorted by what's next. Tap one to open their gallery."}
      </p>
      {lanes.length === 0 && <p className={cn(styles.hintSmall, "chalk-soft")}>{helper ? "Nothing to edit right now." : "No galleries yet."}</p>}
      {lanes.map((l) => (
        <div key={l.id} className={styles.lane}>
          <h2 className={cn(styles.laneTitle, l.hot && styles.laneHot, "chalk")}>
            {l.label} <span className={styles.laneCount}>{l.items.length}</span>
          </h2>
          <ul className={styles.laneList}>
            {l.items.map((i) => (
              <li key={i.reference}>
                <Link className={cn(styles.laneRow, i.urgent && styles.laneRowUrgent)} href={`/admin/galleries/${encodeURIComponent(i.reference)}`}>
                  <span className={styles.laneText}>
                    <span className={cn(styles.laneName, "chalk")}>{i.title}</span>
                    <span className={cn(styles.leadMeta, "chalk-soft")}>
                      {i.parentName} · {i.bundleName}
                      {i.editor ? ` · ${i.editor}` : ""}
                    </span>
                    <span className={cn(styles.laneDetail, "chalk-soft")}>{i.detail}</span>
                  </span>
                  {i.tag ? <span className={styles.todoTag}>{i.tag}</span> : GO[i.lane] ? <span className={styles.laneGo}>{GO[i.lane]}</span> : <span className={styles.laneArrow} aria-hidden="true">›</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
