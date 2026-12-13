"use client";

import { useState } from "react";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import type { AppLocale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import type { FamilyLinkView } from "@/lib/gallery/types";
import en from "@/messages/en.json";
import Lightbox from "./Lightbox";
import { GalleryVideo, PartSwitch, type GalleryPart } from "./VideoPart";
import styles from "./Gallery.module.css";

const TAPES = ["yellow", "blue", "white"] as const;

/**
 * The family link (brief 09, session 3): grandparents and family see the finished photos (and the video), view only. No sign-in, no
 * downloads, no long-press save; the link stops when the family turns it off or the gallery closes.
 */
export default function FamilyLink({
  view,
  token,
  locale,
  m,
  lb,
}: {
  view: FamilyLinkView;
  token: string;
  locale: AppLocale;
  m: typeof en.familyLink;
  lb: { back: string; prev: string; next: string; openPhoto: string; noteFrom: string; photos: string; video: string; play: string; videoFail: string };
}) {
  const [part, setPart] = useState<GalleryPart>("photos");
  const [tab, setTab] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  if (view.state !== "ok") {
    return (
      <section className={cn("container", styles.page)}>
        <ChalkBox className={styles.msg} seed={71} wobble={2.4} strokeWidth={2.4}>
          <h1 className={cn(styles.boxTitle, "chalk-soft")}>{m.titleNoName}</h1>
          <p>{m[view.state]}</p>
        </ChalkBox>
      </section>
    );
  }
  const shown = view.photos.filter((p) => tab === "all" || p.section === tab);
  // w=1 while the photos carry the logo (the family hasn't paid yet)
  const src = (id: string, size: "web" | "view") => `/api/gallery/photo/${encodeURIComponent(id)}?t=${encodeURIComponent(token)}&size=${size}&l=${locale}${view.marked ? "&w=1" : ""}`;
  const until = view.closesAt ? new Date(view.closesAt).toLocaleDateString(locale === "es" ? "es-US" : "en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" }) : null;
  const noSave = (e: React.SyntheticEvent) => e.preventDefault();
  return (
    <section className={cn("container", styles.page)}>
      <div className={styles.head}>
        <div>
          <h1 className={cn(styles.title, "chalk")}>{view.babyName ? fill(m.title, { name: view.babyName }) : m.titleNoName}</h1>
          <p className={cn(styles.lead, "chalk-soft")}>{view.familyName ? fill(m.sub, { family: view.familyName }) : m.subNoName}</p>
          {until && <p className={styles.meta}>{fill(m.meta, { n: String(view.photos.length), date: until })}</p>}
        </div>
      </div>
      {view.note && (
        <ChalkBox className={styles.msg} seed={72} wobble={2.4} strokeWidth={2.4}>
          <p className={styles.quote}>{view.note}</p>
          <p className={styles.from}>{lb.noteFrom}</p>
        </ChalkBox>
      )}
      {view.videos.length > 0 && <PartSwitch part={part} photos={lb.photos} video={lb.video} onPick={setPart} />}
      {part === "video" &&
        view.videos.map((id, i) => <GalleryVideo key={id} src={`/api/gallery/video/${encodeURIComponent(id)}?t=${encodeURIComponent(token)}`} poster={src(id, "web")} play={lb.play} fail={lb.videoFail} seed={81 + i} />)}
      {part === "photos" && view.sections.length > 0 && (
        <div className={styles.tabs} role="tablist">
          {["all", ...view.sections].map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === "all" ? m.all : t}
            </button>
          ))}
        </div>
      )}
      {part === "photos" && <ul className={styles.wall} aria-label={m.metaTitle}>
        {shown.map((p, i) => (
          <li key={p.id} className={styles.tile}>
            <ChalkBox className={styles.frame} seed={100 + i} wobble={2.4} strokeWidth={2.4}>
              <span className={cn(styles.tape, styles[TAPES[i % 3]])} aria-hidden="true" />
              <button type="button" className={styles.openPhoto} aria-label={fill(lb.openPhoto, { n: String(i + 1) })} onClick={() => setOpen(i)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL */}
                <img src={src(p.id, "web")} alt="" loading="lazy" className={styles.photo} onContextMenu={noSave} draggable={false} />
              </button>
            </ChalkBox>
          </li>
        ))}
      </ul>}
      {open !== null && shown[open] && (
        <Lightbox
          label={fill(lb.openPhoto, { n: String(open + 1) })}
          back={lb.back}
          prev={lb.prev}
          next={lb.next}
          index={open}
          count={shown.length}
          src={src(shown[open].id, "view")}
          onMove={(d) => setOpen((open + d + shown.length) % shown.length)}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
