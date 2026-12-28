"use client";

import { useEffect, useState } from "react";
import InspoLightbox, { type LightboxPhoto } from "@/features/shoots/InspoLightbox";
import { isRaw } from "@/lib/gallery/names";
import type { AdminGalleryView } from "@/lib/gallery/types";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

type Pick = AdminGalleryView["picks"][number];

const photoUrl = (p: Pick, big: boolean) => {
  const q = [isRaw(p.name) && "raw=1", big && "big=1"].filter(Boolean).join("&");
  return `/api/admin/client-gallery/photo/${encodeURIComponent(p.id)}${q ? `?${q}` : ""}`;
};

/**
 * Small private OneDrive pictures of their picks (owner only). Tap one to see it big (owner, Dec 27: "so I know which
 * one they're choosing"), with its file name and whether they sent it yet, and Previous / Next through all of them.
 * `max`: how many show before "+3 more". `parents`: they split the photos, so each one says whose it is.
 */
export default function PickThumbs({ picks, max = picks.length, parents }: { picks: Pick[]; max?: number; parents?: Record<"first" | "second", { name: string }> | null }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const at = picks.findIndex((p) => p.id === open);
  const next = at >= 0 && picks.length > 1 ? photoUrl(picks[(at + 1) % picks.length], true) : null;
  // the next one is ready when they tap Next (a RAW photo takes a moment)
  useEffect(() => {
    if (next) new window.Image().src = next;
  }, [next]);
  const big = (p: Pick): LightboxPhoto => ({
    id: p.id,
    src: photoUrl(p, true),
    caption: p.name,
    note: [parents && `${parents[p.who ?? "first"].name}'s pick`, p.bw && "In black and white", p.extra && "Extra photo", p.sent ? "Sent" : "Not sent yet, they can still change it"].filter(Boolean).join(" · "),
    bw: p.bw,
  });
  const shown = all ? picks : picks.slice(0, max);
  return (
    <>
      <div className={styles.slotTags}>
        {shown.map((p) => (
          <button key={p.id} type="button" className={styles.pickThumb} aria-label={`See ${p.name} big`} onClick={() => setOpen(p.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a private OneDrive thumbnail, owner only */}
            <img src={photoUrl(p, false)} alt="" loading="lazy" className={cn(p.bw && styles.pickThumbBw)} />
          </button>
        ))}
        {picks.length > shown.length && (
          <button type="button" className={styles.smallButton} onClick={() => setAll(true)}>
            +{picks.length - shown.length} more
          </button>
        )}
      </div>
      {at >= 0 && <InspoLightbox photos={picks.map(big)} index={at} onIndex={(i) => setOpen(picks[i].id)} onClose={() => setOpen(null)} />}
    </>
  );
}
