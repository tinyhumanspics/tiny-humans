"use client";

import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { chunkSections, MEDIA_GROUPS, resolveMedia, sectionsFor, type ThemeMedia } from "@/config/media";
import type { PortfolioPhoto } from "@/config/portfolio";
import AdminDialog from "./AdminDialog";
import MediaSlot from "./MediaSlot";
import MediaFold from "./MediaFold";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

type Draft = { photos: PortfolioPhoto[]; picks: string[] };
/**
 * A picture being dragged by its handle (owner, Dec 3): it follows the pointer (mouse or finger) and takes the place of
 * the outlined picture when let go. `spots` are the centres of the places (page coordinates, measured at the start);
 * the "+ Add pictures" tile counts as the first place. The place is picked by the dragged picture's centre, so a tap or
 * a small wobble on the handle moves nothing. Near the top or bottom of the screen the page scrolls along.
 */
type Drag = { from: number; target: number; pointerId: number; el: HTMLElement; startX: number; startY: number; x: number; y: number; spots: { i: number; x: number; y: number }[]; home: { x: number; y: number }; raf: number; edgeSince: number; onKey: (e: KeyboardEvent) => void };
/** Where a dragged picture lands: the place whose centre is nearest the dragged picture's centre. */
const nearestSpot = (spots: Drag["spots"], x: number, y: number) =>
  spots.reduce((best, s) => { const d = (s.x - x) ** 2 + (s.y - y) ** 2; return d < best.d ? { i: s.i, d } : best; }, { i: -1, d: Infinity }).i;
/** The screen scrolls when the pointer is this close to its top or bottom edge, faster the closer it is, and up to 3 times
 * as fast after holding there for 1.5 s (a long gallery on a phone). */
const SCROLL_EDGE = 80;

const { maxSections, maxPhotos, landingPicks: maxPicks } = MEDIA_GROUPS.sections;
/** The portfolio page's two parts. The baby photos are saved as sections of `maxPhotos` behind the scenes (see `chunkSections`). */
const PARTS = {
  baby: { group: MEDIA_GROUPS.sections, name: "baby photos", max: maxSections * maxPhotos },
  candid: { group: MEDIA_GROUPS.candid, name: "candid photos", max: MEDIA_GROUPS.candid.maxPhotos },
};
/** Titles made from camera / export file names ("IMG 7378", "TinyHumans DSC09689 Vertical"): parents see the title as their inspo. */
const looksLikeFileName = (title: string) => /^(img|dsc|dscf|pxl|mvimg|screenshot|new photo)\b|^photo \d+$|\d{4,}|tinyhumans|_/i.test(title.trim());

/**
 * Photos / Media → the portfolio page's baby photos (owner, Nov 11: one list, no sections or boxes) or candid photos
 * (owner, Dec 13) for one theme: add, replace, order and remove pictures, their words (English + Spanish; the title is what parents see when they use one as their
 * inspiration) and which baby photos show on the ad page. A theme other than Original shows the Original theme's pictures
 * until something changes here, then it gets its own copy. Every change saves at once, like the rest of this page.
 */
export default function MediaSections({ part, media, base, themeId, isOriginal, themeLabel, baseLabel, spanishLive, busy, setBusy, fail, saveMedia, toPhoto, children }: {
  part: keyof typeof PARTS;
  media: ThemeMedia;
  /** The Original theme's pictures (undefined while editing the Original theme, or before it has any). */
  base?: ThemeMedia;
  themeId: string;
  isOriginal: boolean;
  themeLabel: string;
  baseLabel: string;
  spanishLive: boolean;
  busy: string | null;
  setBusy: (key: string | null) => void;
  fail: (err: unknown, fallback: string) => void;
  saveMedia: (next: ThemeMedia, key: string, okText: string) => Promise<void>;
  toPhoto: (file: File, previous?: PortfolioPhoto | null) => Promise<PortfolioPhoto>;
  /** More tools above the pictures (copy the candid photos from another theme). */
  children?: ReactNode;
}) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<{ from: number; target: number } | null>(null);
  // leaving the page mid-drag stops the scrolling loop
  useEffect(() => () => {
    const d = dragRef.current;
    if (d) { cancelAnimationFrame(d.raf); window.removeEventListener("keydown", d.onKey); }
  }, []);
  const baby = part === "baby";
  const { group, name: partName, max } = PARTS[part];
  const { sections, landingPicks } = sectionsFor(media, base);
  const photos = baby ? sections.flatMap((s) => s.photos) : (media.candid ?? base?.candid ?? []);
  const own = baby ? media.sections : media.candid;
  // a theme with no candid photos anywhere has nothing to say about the Original theme's
  const inheriting = !own && !isOriginal && (baby || photos.length > 0);
  const builtIn = baby && isOriginal && !own;
  // what the ad landing page shows right now (the ticked pictures, else the first 6 that aren't title photos): the ticks match it
  const onLanding = new Set(baby ? resolveMedia(media, base).gallery.map((p) => p.id) : []);
  const automatic = landingPicks.length === 0;
  const landingFull = onLanding.size >= maxPicks;

  const edit = (key: string, okText: string, change: (d: Draft) => void) => {
    const draft: Draft = { photos: [...photos], picks: [...landingPicks] };
    change(draft);
    const copied = inheriting ? ` The ${themeLabel} theme now has its own ${baby ? "pictures" : partName} (the ${baseLabel} theme didn't change).` : "";
    return saveMedia(baby ? { ...media, sections: chunkSections(draft.photos, sections), landingPicks: draft.picks } : { ...media, candid: draft.photos }, key, `${okText}${copied}`);
  };

  const withFiles = async (key: string, e: ChangeEvent<HTMLInputElement>, limit: number, handle: (files: File[]) => Promise<void>) => {
    const files = Array.from(e.target.files ?? []).slice(0, limit);
    e.target.value = "";
    if (!files.length) return;
    setBusy(key);
    try {
      await handle(files);
    } catch (err) {
      setBusy(null);
      fail(err, "Couldn't use that picture.");
    }
  };

  // dragging: the picture follows the pointer, the nearest place is outlined, the page scrolls near the screen's edges
  const follow = () => {
    const d = dragRef.current;
    if (!d) return;
    const x = d.x + window.scrollX;
    const y = d.y + window.scrollY;
    d.el.style.transform = `translate(${x - d.startX}px, ${y - d.startY}px)`;
    const target = nearestSpot(d.spots, d.home.x + x - d.startX, d.home.y + y - d.startY);
    if (target !== d.target) {
      d.target = target;
      setDrag({ from: d.from, target });
    }
  };
  const scrollLoop = (now: number) => {
    const d = dragRef.current;
    if (!d) return;
    const bottom = window.innerHeight - SCROLL_EDGE;
    const step = d.y < SCROLL_EDGE ? -Math.ceil((SCROLL_EDGE - d.y) / 5) : d.y > bottom ? Math.ceil((d.y - bottom) / 5) : 0;
    if (step) {
      if (!d.edgeSince) d.edgeSince = now;
      window.scrollBy(0, Math.round(step * (1 + Math.min(2, (now - d.edgeSince) / 750))));
      follow();
    } else {
      d.edgeSince = 0;
    }
    d.raf = requestAnimationFrame(scrollLoop);
  };
  const endDrag = (commit: boolean) => {
    const d = dragRef.current;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    window.removeEventListener("keydown", d.onKey);
    d.el.style.transform = "";
    dragRef.current = null;
    setDrag(null);
    if (!commit || d.target < 0 || d.target === d.from) return;
    const moved = photos[d.from];
    void edit(`moments-${moved.id}`, `Image ${d.from + 1} is now Image ${d.target + 1}.`, (draft) => { draft.photos.splice(d.target, 0, ...draft.photos.splice(d.from, 1)); });
  };
  const startDrag = (pi: number, e: ReactPointerEvent<HTMLElement>) => {
    const el = e.currentTarget.closest<HTMLElement>("[data-sort]");
    const grid = gridRef.current;
    if (busy !== null || dragRef.current || !el || !grid || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const spots = Array.from(grid.querySelectorAll<HTMLElement>("[data-sort], [data-sort-top]"), (node) => {
      const r = node.getBoundingClientRect();
      return { i: node.dataset.sort === undefined ? 0 : Number(node.dataset.sort), x: r.left + r.width / 2 + window.scrollX, y: r.top + r.height / 2 + window.scrollY };
    });
    const own = el.getBoundingClientRect();
    const home = { x: own.left + own.width / 2 + window.scrollX, y: own.top + own.height / 2 + window.scrollY };
    const onKey = (k: KeyboardEvent) => { if (k.key === "Escape") endDrag(false); };
    window.addEventListener("keydown", onKey);
    dragRef.current = { from: pi, target: pi, pointerId: e.pointerId, el, startX: e.clientX + window.scrollX, startY: e.clientY + window.scrollY, x: e.clientX, y: e.clientY, spots, home, raf: requestAnimationFrame(scrollLoop), edgeSince: 0, onKey };
    setDrag({ from: pi, target: pi });
  };
  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    follow();
  };

  const restart = async () => {
    await saveMedia(baby ? { ...media, sections: null, landingPicks: [] } : { ...media, candid: null }, `${part}-restart`, `The ${themeLabel} theme shows the ${baseLabel} theme's ${baby ? "pictures" : partName} again.`);
    setConfirmRestart(false);
  };

  const summary = baby || photos.length ? `${photos.length} picture${photos.length === 1 ? "" : "s"}${baby ? ` · ${onLanding.size} on the ad page` : ""}` : "none yet";

  return (
    <MediaFold title={group.label} summary={summary}
      where={<>{group.where} To move a picture, drag it by the handle in its top corner. Press <b>Edit</b> on a picture to replace it, move it{baby ? ", change its words (parents see its title as their inspiration) or put it on the ad page" : " or change its words (parents see its title as their inspiration)"}.</>}>
      {children}
      {inheriting && (
        <p className={cn(styles.sectionNote, "chalk-soft")}>
          The {themeLabel} theme uses the {baseLabel} theme&apos;s {baby ? "pictures" : partName}. Change anything below and the {themeLabel} theme gets its own copy; the {baseLabel} theme stays as it is.
        </p>
      )}
      {own && !isOriginal && (baby || Boolean(base?.candid?.length)) && (
        <div className={styles.sectionRestart}>
          <p className={cn(styles.hintSmall, "chalk-soft")}>The {themeLabel} theme has its own {baby ? "pictures" : partName}.</p>
          <button type="button" className={styles.smallButton} onClick={() => setConfirmRestart(true)} disabled={busy !== null}>Start over from the {baseLabel} theme&apos;s {baby ? "pictures" : partName}</button>
        </div>
      )}
      {baby && <p className={cn(styles.sectionNote, "chalk-soft")}>
        <b>Ad page (/home-sweet-home):</b>{" "}
        {automatic
          ? `shows the first ${onLanding.size} pictures (tagged “On the ad page”). To choose them yourself, open Edit on a picture.`
          : `shows the ${onLanding.size} picture${onLanding.size === 1 ? "" : "s"} you chose (tagged “On the ad page”, up to ${maxPicks}).`}
        {!automatic && (
          <>
            {" "}
            <button type="button" className={cn(styles.linkButton, "chalk-soft")} disabled={busy !== null}
              onClick={() => edit("landing-auto", `The ad page shows the first ${maxPicks} pictures automatically again.`, (d) => { d.picks = []; })}>
              Go back to the first {maxPicks} automatically
            </button>
          </>
        )}
      </p>}

      {!photos.length && <p className={cn(styles.hintSmall, "chalk-soft")}>{baby ? "No pictures yet: the gallery is hidden on the website until you add one." : "No candid photos yet: visitors only see the baby photos until you add one."}</p>}
      <div ref={gridRef} className={styles.slotGrid}>
        {/* newest first (owner, Dec 3): new pictures go in front, next to this tile; dragging or Edit still moves any of them */}
        {photos.length < max && (
          <label data-sort-top className={cn(styles.addTile, "chalk-soft")}>
            <input type="file" accept="image/*" multiple className={styles.visuallyHidden} disabled={busy !== null} aria-label={`Add pictures to the ${partName}`}
              onChange={(e) => withFiles(`${part}-add`, e, max - photos.length, async (files) => {
                const added: PortfolioPhoto[] = [];
                for (const f of files) added.push(await toPhoto(f));
                await edit(`${part}-add`, `${added.length} picture${added.length > 1 ? "s" : ""} added at the start of the ${partName}.`, (d) => { d.photos.unshift(...added); });
              })} />
            {busy === `${part}-add` ? "Adding…" : "+ Add pictures"}
          </label>
        )}
        {photos.map((photo, pi) => {
          const name = `Image ${pi + 1}`;
          const photoKey = `moments-${photo.id}`;
          const shown = onLanding.has(photo.id);
          return (
            <div key={`${themeId}-${photo.id}`} data-sort={pi}
              className={cn(styles.sortItem, drag?.from === pi && styles.sortDragging, drag && drag.from !== pi && drag.target === pi && styles.sortTarget)}>
              {photos.length > 1 && (
                // mouse and touch only; the keyboard moves pictures with the buttons in Edit
                <span data-drag-handle aria-hidden="true" title="Drag to move" className={cn(styles.dragHandle, busy !== null && styles.dragHandleOff)}
                  onPointerDown={(e) => startDrag(pi, e)} onPointerMove={moveDrag} onPointerUp={() => endDrag(true)} onPointerCancel={() => endDrag(false)}>
                  <svg viewBox="0 0 12 18" focusable="false">
                    {[3, 9].flatMap((cx) => [3, 9, 15].map((cy) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.7} />))}
                  </svg>
                </span>
              )}
              <MediaSlot name={name} groupLabel={group.label} custom={photo} builtIn={null} busy={busy === photoKey} spanishLive={spanishLive}
                note={inheriting ? `Same as the ${baseLabel} theme` : photo.src.startsWith("/portfolio/") ? "Built-in picture" : undefined}
                tags={shown && <span className={styles.tag}>On the ad page</span>}
                onReplace={(e) => withFiles(photoKey, e, 1, async ([file]) => {
                  const next = await toPhoto(file, photo);
                  await edit(photoKey, `${name} replaced.`, (d) => {
                    d.photos[pi] = next;
                    d.picks = d.picks.map((id) => (id === photo.id ? next.id : id));
                  });
                })}
                onReset={() => edit(photoKey, `${name} removed.`, (d) => {
                  d.photos.splice(pi, 1);
                  d.picks = d.picks.filter((id) => id !== photo.id);
                })}
                resetLabel="Remove from the gallery"
                onDetails={(p) => edit(photoKey, p.caption ? `Caption saved: “${p.caption}”.` : "Saved. No caption, so the photo fills the frame.", (d) => {
                  d.photos[pi] = p;
                })}>
                {looksLikeFileName(photo.title) && (
                  <p className={cn(styles.error, styles.slotWarning, "chalk-soft")}>“{photo.title}” looks like a file name. Give it a nicer title below: parents see it when they use this picture as their inspiration.</p>
                )}
                <p className={cn(styles.label, "chalk-soft")}>Place in the gallery</p>
                <div className={styles.slotTools}>
                  <button type="button" className={styles.smallButton} disabled={pi === 0 || busy !== null} aria-label={`Move ${name} earlier`}
                    onClick={() => edit(photoKey, `${name} moved.`, (d) => d.photos.splice(pi - 1, 0, ...d.photos.splice(pi, 1)))}>← Earlier</button>
                  <button type="button" className={styles.smallButton} disabled={pi === photos.length - 1 || busy !== null} aria-label={`Move ${name} later`}
                    onClick={() => edit(photoKey, `${name} moved.`, (d) => d.photos.splice(pi + 1, 0, ...d.photos.splice(pi, 1)))}>Later →</button>
                  <button type="button" className={styles.smallButton} disabled={pi === 0 || busy !== null} aria-label={`Move ${name} to the top`}
                    onClick={() => edit(photoKey, `${name} moved to the top.`, (d) => { d.photos.unshift(...d.photos.splice(pi, 1)); })}>To the top</button>
                </div>
                {baby && <label className={styles.toggle}>
                  <input type="checkbox" checked={shown} disabled={busy !== null || (!shown && landingFull)} aria-label={`${name}: on the ad page`}
                    onChange={(e) => {
                      // the first change while it's automatic starts from the pictures showing now
                      const showing = automatic ? [...onLanding] : landingPicks;
                      const next = e.target.checked ? [...showing, photo.id] : showing.filter((id) => id !== photo.id);
                      const ok = e.target.checked ? `${name} added to the ad page.`
                        : next.length ? `${name} taken off the ad page.`
                        : `${name} taken off the ad page. Nothing is chosen now, so it shows the first ${maxPicks} pictures automatically again.`;
                      return edit(photoKey, ok, (d) => { d.picks = next; });
                    }} />
                  <span className="chalk-soft">Show on the ad page{automatic && shown ? " (picked automatically)" : ""}</span>
                </label>}
              </MediaSlot>
            </div>
          );
        })}
      </div>
      {photos.length >= max && <p className={cn(styles.hintSmall, "chalk-soft")}>That&apos;s the most pictures ({max}). Remove one to add another.</p>}
      {builtIn && <p className={cn(styles.hintSmall, "chalk-soft")}>These are the built-in pictures until you change something.</p>}

      {confirmRestart && (
        <AdminDialog labelledBy={`${part}-restart-t`} describedBy={`${part}-restart-d`} onClose={() => setConfirmRestart(false)} busy={busy !== null}>
          <h3 id={`${part}-restart-t`} className={cn(styles.h3, "chalk")}>Start over from the {baseLabel} theme&apos;s {baby ? "pictures" : partName}?</h3>
          <p id={`${part}-restart-d`} className={cn(styles.muted, "chalk-soft")}>
            The {themeLabel} theme&apos;s own {partName} are deleted, and it shows the {baseLabel} theme&apos;s {baby ? "pictures" : partName} again. This can&apos;t be undone.
          </p>
          <div className={styles.photoBar}>
            <button type="button" className={styles.smallButton} onClick={() => setConfirmRestart(false)} disabled={busy !== null}>Cancel</button>
            <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={restart} disabled={busy !== null}>{busy ? "Saving…" : "Start over"}</button>
          </div>
        </AdminDialog>
      )}
    </MediaFold>
  );
}
