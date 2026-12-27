"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ReviewStars from "@/features/reviews/ReviewStars";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import type { AppLocale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import type { FamilyFinal, FamilyGallery } from "@/lib/gallery/types";
import en from "@/messages/en.json";
import Lightbox from "./Lightbox";
import Originals from "./Originals";
import { GalleryVideo, PartSwitch, type GalleryPart } from "./VideoPart";
import { downloadEach, downloadStraight, downloadZip, toFiles, uniqueNames, useTouchFirst, videoTypeOf, type SaveFile } from "./save";
import styles from "./Gallery.module.css";

type M = typeof en.gallery;
const TAPES = ["yellow", "blue", "white"] as const;
const BATCH = 10;
/** A phone holds the whole video to open its share menu; a bigger one (a raw export) downloads straight instead. */
const SHARE_MAX = 200_000_000;
const dateLong = (iso: string, locale: AppLocale) => new Date(iso).toLocaleDateString(locale === "es" ? "es-US" : "en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });

/**
 * The delivered gallery (brief 09, session 3): the cover and the owner's note, how long it's open, the happiness
 * promise, "Pay my balance" while unpaid (downloads unlock once paid), the finished photos with hearts (favorites),
 * Save to my phone / Download, Share with family. Families with a video switch between Photos and Video. Extra photos bought later are chosen on the sneak peek page.
 * The owner can make it view only ("Let them download the finished photos" off, owner Dec 15): no download buttons, even
 * after paying. When the owner lets them download their sneak peek (the RAW files), its box shows here too.
 */
export default function Final({
  g,
  final: f,
  m,
  locale,
  onChange,
  onAddMore,
  onSignOut,
  onSignedOut,
  preview,
}: {
  g: FamilyGallery;
  final: FamilyFinal;
  m: M;
  locale: AppLocale;
  onChange: (g: FamilyGallery) => void;
  onAddMore: () => void;
  onSignOut: () => void;
  onSignedOut: () => void;
  /**
   * The owner's "See what they see" (owner, Dec 17): the photos load for the owner, and anything that would save, send
   * or download shows this note instead.
   */
  preview?: string;
}) {
  const [part, setPart] = useState<GalleryPart>("photos");
  const [tab, setTab] = useState("all");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState<SaveFile[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const phone = useTouchFirst();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const say = (text: string) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4000);
  };
  const call = async (url: string, init: RequestInit) => {
    if (preview) {
      say(preview);
      throw new Error("preview");
    }
    const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
    if (res.status === 401) {
      onSignedOut();
      throw new Error("signed_out");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error ?? "generic");
    return data;
  };
  const fail = (e: unknown) => (e as Error).message === "unpaid" ? say(m.tLock) : !["signed_out", "preview"].includes((e as Error).message) && say(m.generic);

  // hearts live here: each tap shows at once; only the newest answer from the server sets the list (fast taps)
  const [favList, setFavList] = useState(f.favorites);
  const favSeq = useRef(0);
  const favs = new Set(favList);
  const shown = f.photos.filter((p) => tab === "all" || (tab === "favorites" ? favs.has(p.id) : p.section === tab));
  // w=1 while the photos carry the logo (not paid yet): after paying, new URLs, so no marked copy comes from the cache
  const photoUrl = (pid: string, size: "web" | "view") => `/api/gallery/photo/${encodeURIComponent(pid)}?g=${g.id}&size=${size}&l=${locale}${f.marked ? "&w=1" : ""}${preview ? "&o=1" : ""}`;
  const more = Math.max(0, g.limit - g.sent.length);
  const label = (k: "dlAll" | "dlAllV" | "dlSel" | "dlOne" | "dlVideo") => (phone ? m[`${k}P`] : m[k]);
  const hasVideo = f.videos.length > 0;
  // downloads: the owner's switch, then the balance (the buttons look locked until paid)
  const dl = f.downloads;
  const canSave = dl && f.paid;

  const favorite = async (pid: string) => {
    const on = !favs.has(pid);
    const flip = (list: string[], add: boolean) => (add ? [...list.filter((x) => x !== pid), pid] : list.filter((x) => x !== pid));
    setFavList((list) => flip(list, on));
    if (preview) return;
    const mine = ++favSeq.current;
    try {
      const d = (await call(`/api/gallery/${g.id}/favorites`, { method: "PUT", body: JSON.stringify({ itemId: pid, on }) })) as { favorites: string[] };
      if (mine === favSeq.current) setFavList(d.favorites);
    } catch (e) {
      setFavList((list) => flip(list, !on));
      fail(e);
    }
  };

  /** One, selected or all: phones get the share menu (Save to Photos), computers a download (several = one zip). */
  const save = async (ids: string[]) => {
    if (!f.paid) return say(m.tLock);
    if (preview) return say(preview);
    if (!ids.length) return say(m.noSel);
    setBusy(true);
    try {
      const { files } = (await call(`/api/gallery/${g.id}/downloads`, { method: "POST", body: JSON.stringify({ itemIds: ids }) })) as { files: SaveFile[] };
      if (phone) setSaving(files);
      else if (files.length === 1) {
        downloadEach(await toFiles(files));
        say(m.dlStarted);
      } else {
        say(m.zipping);
        await downloadZip(files, `${m.zipName} - ${g.babyName ? `Baby ${g.babyName}` : g.parentName}`);
        say(m.dlStarted);
      }
    } catch (e) {
      if ((e as Error).message === "unpaid" || (e as Error).message === "signed_out") fail(e);
      else say(m.dlFail);
    } finally {
      setBusy(false);
    }
  };

  /** The video: phones get the share menu ("Save Video"), computers (and a very big file) a plain download. */
  const saveVideo = async (v: FamilyFinal["videos"][number]) => {
    if (!f.paid) return say(m.tLock);
    if (preview) return say(preview);
    setBusy(true);
    try {
      const { files } = (await call(`/api/gallery/${g.id}/downloads`, { method: "POST", body: JSON.stringify({ itemIds: [v.id] }) })) as { files: SaveFile[] };
      if (phone && v.size > 0 && v.size <= SHARE_MAX) setSaving(files);
      else {
        downloadStraight(files[0]);
        say(m.dlStarted);
      }
    } catch (e) {
      if ((e as Error).message === "unpaid" || (e as Error).message === "signed_out") fail(e);
      else say(m.dlFail);
    } finally {
      setBusy(false);
    }
  };

  const steps = m.steps.map((s, i) => ({ s, state: i === 2 ? "on" : "done" }));
  const cover = f.coverId;
  // above the photos, under the video (so the video fits on a phone's screen)
  const bar = (
    <div className={styles.bar}>
      {part === "photos" && selecting && (
        <>
          <span>{fill(m.picked, { n: String(selected.length) })}</span>
          <ChalkButton variant="outline" seed={20} onClick={() => void save(selected)} disabled={busy}>{label("dlSel")}</ChalkButton>
        </>
      )}
      <span className={styles.sp} />
      <button type="button" className={styles.textLink} onClick={() => (preview ? say(preview) : onSignOut())}>{m.out}</button>
    </div>
  );

  return (
    <section className={cn("container", styles.page)}>
      <div className={styles.head}>
        <div>
          <h1 className={cn(styles.title, "chalk")}>{fill(g.welcome.family ? m.welcomeFamily : m.welcome, { name: g.welcome.name })}</h1>
          <p className={cn(styles.lead, "chalk-soft")}>{dl ? (hasVideo ? m.subFinalV : m.subFinal) : hasVideo ? m.subFinalVNoDl : m.subFinalNoDl}</p>
          <p className={styles.meta}>
            <span>{fill(m.metaFinal, { n: String(f.photos.length) })}</span>
            <span>{fill(m.date, { date: new Date(`${g.sessionDate}T12:00:00`).toLocaleDateString(locale === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric" }) })}</span>
            <span>{g.bundleName}</span>
          </p>
          <ol className={styles.steps}>
            {steps.map((x) => (
              <li key={x.s} className={styles[x.state]} aria-current={x.state === "on" ? "step" : undefined}>
                {x.state === "done" ? "✓ " : ""}
                {x.s}
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.actions}>
          {dl && <ChalkButton variant="outline" seed={15} onClick={() => (setPart("photos"), setSelecting(!selecting), setSelected([]))}>{selecting ? m.done : m.select}</ChalkButton>}
          <ChalkButton variant="outline" seed={16} onClick={() => setSharing(true)}>{m.share}</ChalkButton>
          {dl && (
            <ChalkButton variant="solid" seed={17} className={f.paid ? undefined : styles.locked} onClick={() => void save(f.photos.map((p) => p.id))} disabled={busy}>
              {label(hasVideo ? "dlAllV" : "dlAll")}
            </ChalkButton>
          )}
          {/* "Want more photos?" (owner, Dec 20): their extras page, while it has something left */}
          {g.extrasUrl && <ChalkButton variant="outline" seed={19} href={g.extrasUrl}>{m.wantMore}</ChalkButton>}
        </div>
      </div>

      <ChalkBox className={styles.msg} seed={51} wobble={2.4} strokeWidth={2.4}>
        <div className={styles.fin}>
          {cover && (
            <ChalkBox className={cn(styles.frame, styles.cover)} seed={52} wobble={2.4} strokeWidth={2.4}>
              <span className={cn(styles.tape, styles.yellow)} aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL */}
              <img src={photoUrl(cover, "web")} alt="" className={cn(styles.photo, canSave && styles.canSave)} />
            </ChalkBox>
          )}
          <div>
            <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.finalH}</h2>
            {f.note && (
              <>
                <p className={styles.quote}>{f.note}</p>
                <p className={styles.from}>{m.noteFrom}</p>
              </>
            )}
            <ul className={styles.finList}>
              {f.closesAt && <li>{fill(dl ? m.openTil : m.openTilNoDl, { date: dateLong(f.closesAt, locale) })}</li>}
              <li>{m.promise}</li>
            </ul>
          </div>
        </div>
      </ChalkBox>

      {!f.paid && f.payUrl && (
        <ChalkBox className={cn(styles.msg, styles.payBar)} seed={54} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <div>
            <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.payH}</h2>
            {/* the second parent (owner, Dec 27): it isn't "your" balance, and either one can pay it */}
            <p>{g.partner?.second ? fill(dl ? m.payTwoBar : m.payTwoBarNoDl, { name: g.partner.name }) : dl ? m.payP : m.payPNoDl}</p>
          </div>
          <ChalkButton variant="solid" seed={18} href={f.payUrl}>{g.partner?.second ? m.payTwoB : m.payB}</ChalkButton>
        </ChalkBox>
      )}

      {/* "Loved your session?" above the photos until they leave a review (owner, Dec 17); after, a thank-you at the bottom */}
      {g.review && !g.review.done && (
        <ChalkBox className={styles.msg} seed={56} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.rvH}</h2>
          <p>{m.rvP}</p>
          <ReviewStars url={g.review.url} label={m.rvStars} star={m.rvStar} />
        </ChalkBox>
      )}

      {f.pending > 0 && (
        <ChalkBox className={styles.msg} seed={59} wobble={2.4} strokeWidth={2.4}>
          <p>{f.pending === 1 ? fill(m.pendPOne, { h: String(f.pendingHours ?? 72) }) : fill(m.pendP, { n: String(f.pending), h: String(f.pendingHours ?? 72) })}</p>
        </ChalkBox>
      )}
      {g.choosing && more > 0 && (
        <ChalkBox className={styles.msg} seed={57} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{more === 1 ? m.moreHOne : fill(m.moreH, { n: String(more) })}</h2>
          <p>{m.subMore}</p>
          <ChalkButton variant="solid" seed={58} onClick={() => (preview ? say(preview) : onAddMore())}>{m.moreB}</ChalkButton>
        </ChalkBox>
      )}

      <Originals g={g} m={m} call={call} say={say} preview={preview} />

      {hasVideo && <PartSwitch part={part} photos={m.photos} video={m.video} onPick={setPart} />}
      {part === "photos" && (
        <div className={styles.tabs} role="tablist">
          {["all", ...f.sections, "favorites"].map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === "all" ? m.all : t === "favorites" ? `${m.favorites}${favList.length ? ` (${favList.length})` : ""}` : t}
            </button>
          ))}
        </div>
      )}
      {part === "photos" && bar}

      {part === "video" ? (
        f.videos.map((v, i) => (
          <GalleryVideo key={v.id} src={`/api/gallery/video/${encodeURIComponent(v.id)}?g=${g.id}${preview ? "&o=1" : ""}`} poster={photoUrl(v.id, "web")} play={m.play} fail={m.videoFail} wait={f.marked ? m.videoWait : undefined} seed={81 + i}>
            {dl && <ChalkButton variant="outline" seed={91 + i} className={f.paid ? undefined : styles.locked} onClick={() => void saveVideo(v)} disabled={busy}>{label("dlVideo")}</ChalkButton>}
          </GalleryVideo>
        ))
      ) : shown.length ? (
        <ul className={styles.wall} aria-label={m.metaTitle}>
          {shown.map((p, i) => {
            const n = i + 1;
            const sel = selected.includes(p.id);
            return (
              <li key={p.id} className={cn(styles.tile, sel && styles.selected)}>
                <ChalkBox className={styles.frame} seed={100 + i} wobble={2.4} strokeWidth={2.4}>
                  <span className={cn(styles.tape, styles[TAPES[i % 3]])} aria-hidden="true" />
                  {selecting && <span className={styles.pickBox} aria-hidden="true" />}
                  <button
                    type="button"
                    className={styles.openPhoto}
                    aria-label={fill(m.openPhoto, { n: String(n) })}
                    aria-pressed={selecting ? sel : undefined}
                    onClick={() => (selecting ? setSelected(sel ? selected.filter((x) => x !== p.id) : [...selected, p.id]) : setLightbox(i))}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL */}
                    <img src={photoUrl(p.id, "web")} alt="" loading="lazy" className={cn(styles.photo, canSave && styles.canSave)} onContextMenu={canSave ? undefined : (e) => e.preventDefault()} draggable={canSave} />
                  </button>
                  <div className={styles.tools}>
                    <button type="button" className={cn(styles.icon, favs.has(p.id) && styles.faved)} aria-pressed={favs.has(p.id)} aria-label={`${m.favorite} ${n}`} onClick={() => void favorite(p.id)}>
                      <ChalkDoodle name="heart" size={24} strokeWidth={3} grain={false} />
                    </button>
                    {dl && (
                      <button type="button" className={cn(styles.icon, !f.paid && styles.locked)} aria-label={`${label("dlOne")} ${n}`} onClick={() => void save([p.id])}>
                        <ChalkDoodle name="download" size={24} strokeWidth={3} grain={false} />
                      </button>
                    )}
                  </div>
                </ChalkBox>
                {/* its number, so they can tell us which one (owner, Dec 19: like the sneak peek) */}
                <p className={styles.ref}>{p.name}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <h3 className={cn(styles.boxTitle, "chalk-soft")}>{m.noFavH}</h3>
          <p>{m.noFav}</p>
        </div>
      )}
      {part === "video" && bar}

      {g.review?.done && (
        <ChalkBox className={cn(styles.msg, styles.reviewCard)} seed={55} wobble={2.4} strokeWidth={2.4}>
          <div>
            <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.rvDoneH}</h2>
            <p>{m.rvDoneP}</p>
          </div>
          <ChalkButton variant="outline" seed={19} href={g.review.url}>{m.rvDoneB}</ChalkButton>
        </ChalkBox>
      )}

      {lightbox !== null && shown[lightbox] && (
        <Lightbox
          label={fill(m.openPhoto, { n: String(lightbox + 1) })}
          back={m.back}
          prev={m.prev}
          next={m.next}
          index={lightbox}
          count={shown.length}
          src={photoUrl(shown[lightbox].id, "view")}
          caption={shown[lightbox].name}
          canSave={canSave}
          paused={saving !== null}
          onMove={(d) => setLightbox((lightbox + d + shown.length) % shown.length)}
          onClose={() => setLightbox(null)}
        >
          <button type="button" className={cn(styles.lbLike, favs.has(shown[lightbox].id) && styles.lbLiked)} aria-pressed={favs.has(shown[lightbox].id)} onClick={() => void favorite(shown[lightbox].id)}>
            <ChalkDoodle name="heart" size={28} strokeWidth={3} grain={false} />
            <span>{m.favorite}</span>
          </button>
          {dl && (
            <button type="button" className={cn(styles.lbLike, styles.lbSave, !f.paid && styles.locked)} onClick={() => void save([shown[lightbox].id])} disabled={busy}>
              <ChalkDoodle name="download" size={26} strokeWidth={3} grain={false} />
              <span>{label("dlOne")}</span>
            </button>
          )}
        </Lightbox>
      )}

      {sharing && <ShareDialog g={g} f={f} m={m} locale={locale} call={call} onChange={onChange} onClose={() => setSharing(false)} say={say} />}
      {saving && <SaveSheet files={saving} m={m} onClose={() => setSaving(null)} say={say} />}
      {createPortal(<p className={cn(styles.toast, toast && styles.toastOn, lightbox !== null && styles.toastHigh)} role="status" aria-live="polite">{toast}</p>, document.body)}
    </section>
  );
}

/** "Share with family": the view-only link (Copy), a new one (the old one stops working), or off. */
function ShareDialog({ g, f, m, locale, call, onChange, onClose, say }: { g: FamilyGallery; f: FamilyFinal; m: M; locale: AppLocale; call: (url: string, init: RequestInit) => Promise<unknown>; onChange: (g: FamilyGallery) => void; onClose: () => void; say: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  const set = async (on: boolean) => {
    setBusy(true);
    try {
      const d = (await call(`/api/gallery/${g.id}/link`, { method: "POST", body: JSON.stringify({ on, locale }) })) as { link: string | null };
      onChange({ ...g, final: { ...f, link: d.link } });
      say(!on ? m.linkOff : f.link ? m.linkNew : m.linkMade);
    } catch (e) {
      if ((e as Error).message !== "preview") say(m.generic);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(f.link ?? "");
      say(m.copied);
    } catch {
      say(f.link ?? "");
    }
  };
  return createPortal(
    <div className={styles.dialogBack} role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="share-title" className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <ChalkBox className={styles.dlg} seed={37} wobble={2.4} strokeWidth={2.4}>
          <h2 id="share-title" className={cn(styles.boxTitle, "chalk-soft")}>{m.shH}</h2>
          <p>{f.videos.length ? m.shPV : m.shP}</p>
          {f.link ? (
            <div className={styles.shareLink}>
              <input className={styles.input} readOnly value={f.link} aria-label={m.shH} onFocus={(e) => e.target.select()} />
              <ChalkButton variant="solid" seed={38} onClick={() => void copy()}>{m.copy}</ChalkButton>
            </div>
          ) : (
            <p className={styles.hint}>{m.linkIsOff}</p>
          )}
          <div className={styles.dlgRow}>
            <ChalkButton variant="outline" seed={39} onClick={() => void set(true)} disabled={busy}>{f.link ? m.newLink : m.makeLink}</ChalkButton>
            {f.link && <ChalkButton variant="outline" seed={41} onClick={() => void set(false)} disabled={busy}>{m.offLink}</ChalkButton>}
            <ChalkButton variant="outline" seed={40} onClick={onClose}>{m.closeDlg}</ChalkButton>
          </div>
        </ChalkBox>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Phones: the photos (or the video) go to the share menu, photos 10 at a time. Each group is fetched first, so the tap on "Save photos 1–10"
 * opens the menu at once (phones only open it straight from a tap). Without a share menu: plain downloads.
 */
function SaveSheet({ files, m, onClose, say }: { files: SaveFile[]; m: M; onClose: () => void; say: (t: string) => void }) {
  const list = uniqueNames(files);
  const video = list.length === 1 && videoTypeOf(list[0].name) !== null;
  const [batch, setBatch] = useState(0);
  const [got, setGot] = useState<{ batch: number; files: File[] } | null>(null);
  const ready = got?.batch === batch ? got.files : null;
  const a = batch * BATCH;
  const b = Math.min(list.length, a + BATCH);
  useEffect(() => {
    let live = true;
    toFiles(list.slice(a, b))
      .then((files) => live && setGot({ batch, files }))
      .catch(() => {
        if (!live) return;
        say(m.dlFail);
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one group at a time
  }, [batch]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const go = async () => {
    if (!ready) return;
    const next = () => (b < list.length ? setBatch(batch + 1) : (say(m.saveDone), onClose()));
    if (navigator.canShare?.({ files: ready })) {
      try {
        await navigator.share({ files: ready });
        next();
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        downloadEach(ready);
        next();
      }
    } else {
      downloadEach(ready);
      next();
    }
  };
  return createPortal(
    <div className={styles.dialogBack} role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="save-title" className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <ChalkBox className={styles.dlg} seed={63} wobble={2.4} strokeWidth={2.4}>
          <h2 id="save-title" className={cn(styles.boxTitle, "chalk-soft")}>{m.saveH}</h2>
          <p>{video ? m.saveVideoP : m.saveP}</p>
          <div className={styles.dlgRow}>
            <ChalkButton variant="outline" seed={64} onClick={onClose}>{m.closeDlg}</ChalkButton>
            <ChalkButton variant="solid" seed={65} onClick={() => void go()} disabled={!ready}>
              {video ? (ready ? m.saveVideo : m.saveVideoPrep) : !ready ? fill(m.savePrep, { a: String(a + 1), b: String(b) }) : list.length === 1 ? m.saveBtnOne : fill(m.saveBtn, { a: String(a + 1), b: String(b) })}
            </ChalkButton>
          </div>
        </ChalkBox>
      </div>
    </div>,
    document.body,
  );
}
