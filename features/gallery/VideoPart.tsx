"use client";

import { useRef, useState, type ReactNode } from "react";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import { cn } from "@/lib/cn";
import styles from "./Gallery.module.css";

export type GalleryPart = "photos" | "video";

/**
 * "Photos" and "Video" above the finished photos (owner, Dec 12): only families with a video see it. A tap brings the
 * two buttons up under the header, so a phone shows the whole video.
 */
export function PartSwitch({ part, photos, video, onPick }: { part: GalleryPart; photos: string; video: string; onPick: (p: GalleryPart) => void }) {
  return (
    <div className={styles.parts} role="tablist">
      {(["photos", "video"] as const).map((p) => (
        <button key={p} type="button" role="tab" aria-selected={part === p} onClick={(e) => {
          const button = e.currentTarget;
          onPick(p);
          requestAnimationFrame(() => button.scrollIntoView({ block: "start" }));
        }}>
          {p === "video" && <ChalkDoodle name="play" size={22} strokeWidth={3} grain={false} />}
          {p === "video" ? video : photos}
        </button>
      ))}
    </div>
  );
}

/**
 * The finished video (owner, Dec 12): a still from it with a play button; the tap plays it right there, with the phone's
 * own controls (full screen too). It streams from OneDrive through /api/gallery/video. `wait`: why it doesn't open yet
 * (the balance isn't paid); then it's only the still, with the logo.
 */
export function GalleryVideo({ src, poster, play, fail, wait, seed, children }: { src: string; poster: string; play: string; fail: string; wait?: string; seed: number; children?: ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"still" | "on" | "failed">("still");
  const start = () => {
    const video = ref.current;
    if (!video) return;
    if (state === "failed") video.load();
    setState("on");
    // a video that can't load answers onError; anything else (the tap was cancelled) leaves the controls to try again
    video.play().catch(() => undefined);
  };
  const noSave = (e: React.SyntheticEvent) => e.preventDefault();
  return (
    <div className={styles.video}>
      {wait && <p className={styles.videoWait}>{wait}</p>}
      <ChalkBox className={cn(styles.frame, styles.videoFrame)} seed={seed} wobble={2.4} strokeWidth={2.4}>
        <span className={cn(styles.tape, styles.yellow)} aria-hidden="true" />
        {wait ? (
          // eslint-disable-next-line @next/next/no-img-element -- our own private photo URL
          <img src={poster} alt="" className={styles.screen} onContextMenu={noSave} draggable={false} />
        ) : (
          <video ref={ref} className={styles.screen} src={src} poster={poster} preload="none" playsInline controls={state === "on"} controlsList="nodownload" onError={() => setState("failed")} onContextMenu={noSave} />
        )}
        {!wait && state !== "on" && (
          <button type="button" className={styles.play} aria-label={play} onClick={start}>
            <ChalkDoodle name="play" size={46} strokeWidth={3} grain={false} />
          </button>
        )}
      </ChalkBox>
      {state === "failed" && <p className={styles.error} role="alert">{fail}</p>}
      {children}
    </div>
  );
}
