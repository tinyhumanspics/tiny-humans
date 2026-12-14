"use client";

import { useState, type ChangeEvent } from "react";
import { themes, THEME_IDS, type TinyHumansTheme } from "@/config/themes";
import { emptyThemeMedia, LANDING_FROM_ABOUT, MEDIA_GROUPS, resolveMedia, type ThemeMedia } from "@/config/media";
import type { PortfolioPhoto } from "@/config/portfolio";
import type { SiteSettings } from "@/lib/settings/types";
import { preparePhoto } from "@/lib/admin/client";
import MediaSections from "./MediaSections";
import MediaFold from "./MediaFold";
import Slot from "./MediaSlot";
import { TranslationStatus } from "./FillSpanish";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

type Upload = (b: Blob) => Promise<{ src: string }>;
type Note = { kind: "ok" | "error"; text: string } | null;
type SlotPath = ["landing" | "about" | "email" | "bigBox", number];

const newId = () => `photo-${Math.random().toString(36).slice(2, 9)}`;
const titleFromFile = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "New photo";
const clone = (m: ThemeMedia): ThemeMedia => JSON.parse(JSON.stringify(m));
const ABOUT_NOTE = "Using the About Us photo";
const PICK_NOTE = "Using the first ad-page photo from “Baby photos”";
/** A part's one-line summary: "2 pictures · 1 of your own". */
const countLine = (photos: (PortfolioPhoto | null | undefined)[], total: number, others: string) => {
  const own = photos.filter(Boolean).length;
  return `${total} picture${total === 1 ? "" : "s"} · ${own ? `${own === total ? (total === 1 ? "yours" : "all yours") : `${own} of your own`}` : others}`;
};

/**
 * Photos / Media: every editable picture, grouped by WHERE it appears on the
 * website, for one theme at a time. Each theme is stored independently.
 */
export default function MediaPanel({ settings, onSave, upload }: { settings: SiteSettings; onSave: (s: SiteSettings) => Promise<SiteSettings>; upload: Upload }) {
  const [themeId, setThemeId] = useState<TinyHumansTheme>(settings.themeId);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const media = settings.media[themeId] ?? emptyThemeMedia();
  /** Other themes show the Original theme's picture wherever they have none of their own. */
  const base = themeId === "default" ? undefined : settings.media.default;
  const baseLabel = themes.default.label;
  const live = themeId === settings.themeId;
  // empty landing slots: the Original theme's landing photo, else the matching About Us photo, and for the big top
  // photo the first ad-page pick from the baby photos (as on the website)
  const firstPick = resolveMedia(media, base).gallery[0] ?? null;
  const landingFromAbout = LANDING_FROM_ABOUT.map((a) => (a === null ? firstPick : (media.about?.[a] ?? base?.about?.[a] ?? null)));
  const landingInherited = MEDIA_GROUPS.landing.slots.map((_, i) => base?.landing?.[i] ?? landingFromAbout[i]);
  const landingNotes = MEDIA_GROUPS.landing.slots.map((_, i) => (!base?.landing?.[i] && landingFromAbout[i] ? (LANDING_FROM_ABOUT[i] === null ? PICK_NOTE : ABOUT_NOTE) : undefined));
  const label = themes[themeId].label;
  const themesWithCandid = THEME_IDS.filter((id) => id !== themeId && settings.media[id]?.candid?.length);

  const saveMedia = async (next: ThemeMedia, key: string, okText: string) => {
    setBusy(key);
    setNote(null);
    try {
      await onSave({ ...settings, media: { ...settings.media, [themeId]: next } });
      setNote({ kind: "ok", text: `${okText} ${live ? "It's live on the website now." : `Visitors will see it when the ${label} theme is active.`}` });
    } catch (e) {
      setNote({ kind: "error", text: e instanceof Error ? e.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(null);
    }
  };

  // owner, Nov 16: one theme's pictures into another in one go (e.g. Thanksgiving's on Christmas for now)
  const copyTheme = async (copyFrom: TinyHumansTheme) => {
    const from = themes[copyFrom].label;
    if (!window.confirm(`Copy every picture from ${from} into ${label}? The pictures ${label} has now are replaced; ${from} keeps its own.`)) return;
    await saveMedia(clone(settings.media[copyFrom] ?? emptyThemeMedia()), "copy", `${label} now has all of ${from}'s pictures.`);
  };

  // owner, Dec 13: the same for the candid photos alone, so the theme keeps its other pictures
  const copyCandid = async (copyFrom: TinyHumansTheme) => {
    const from = themes[copyFrom].label;
    if (media.candid?.length && !window.confirm(`Copy the candid photos from ${from} into ${label}? The candid photos ${label} has now are replaced; ${from} keeps its own.`)) return;
    await saveMedia({ ...media, candid: structuredClone(settings.media[copyFrom]?.candid ?? []) }, "copy-candid", `${label} now has ${from}'s candid photos.`);
  };

  const toPhoto = async (file: File, previous?: PortfolioPhoto | null): Promise<PortfolioPhoto> => {
    const { blob, width, height } = await preparePhoto(file);
    const { src } = await upload(blob);
    const title = previous?.title && previous.src !== src ? previous.title : titleFromFile(file.name);
    return { id: newId(), src, width, height, title, alt: previous?.alt || title, caption: previous?.caption ?? "", spanish: previous?.spanish ?? null };
  };

  const setSlot = async (path: SlotPath, photo: PortfolioPhoto | null, okText: string) => {
    const next = clone(media);
    if (path[0] === "landing") next.landing[path[1]] = photo;
    else if (path[0] === "about") next.about[path[1]] = photo;
    else if (path[0] === "bigBox") next.bigBox = [photo];
    else (next.email ??= emptyThemeMedia().email)[path[1]] = photo;
    await saveMedia(next, path.join("-"), okText);
  };

  const replace = async (path: SlotPath, current: PortfolioPhoto | null, slotName: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(path.join("-"));
    try {
      await setSlot(path, await toPhoto(file, current), `${slotName} replaced.`);
    } catch (err) {
      setBusy(null);
      setNote({ kind: "error", text: err instanceof Error ? err.message : "Couldn't use that picture." });
    }
  };

  return (
    <section className={styles.section} aria-labelledby="media-title">
      <h2 id="media-title" className={cn(styles.h2, "chalk")}>Pictures by website section</h2>
      <p className={cn(styles.muted, "chalk-soft")}>1. Pick the theme. 2. Open the part of the website you want to change. 3. Press <b>Edit</b> on a picture. Every change saves right away.</p>
      <div className={styles.editTabs} role="group" aria-label="Theme to edit">
        {THEME_IDS.map((id) => (
          <button key={id} type="button" className={cn(styles.tab, themeId === id ? styles.tabActive : "")} aria-pressed={themeId === id} onClick={() => { setThemeId(id); setNote(null); }}>
            {themes[id].label}{id === settings.themeId ? " · live" : ""}
          </button>
        ))}
      </div>
      <p className={cn(styles.editingFor, "chalk-soft")} aria-live="polite">
        Editing: <b>{label}</b> {live ? <span className={styles.mediaLiveTag}>live on the site now</span> : <span className={styles.mediaOffTag}>not the active theme</span>}
      </p>
      {themeId !== "default" && <p className={cn(styles.hintSmall, "chalk-soft")}>Any spot you leave empty here shows the {baseLabel} theme&apos;s picture, so only replace the ones you want different.</p>}
      <CopyFrom key={themeId} id="media-copy-from" label="Copy all pictures from" from={THEME_IDS.filter((id) => id !== themeId)} into={label} busy={busy !== null} copying={busy === "copy"} onCopy={copyTheme} />
      <TranslationStatus />


      <FixedPlaceholderGroup
        definition={MEDIA_GROUPS.landing}
        kind="landing"
        photos={media.landing}
        inherited={landingInherited}
        inheritedNotes={landingNotes}
        inheritedLabel={baseLabel}
        themeId={themeId}
        busy={busy}
        replace={replace}
        setSlot={setSlot}
      />

      {(["baby", "candid"] as const).map((part) => (
        <MediaSections key={part} part={part} media={media} base={base} themeId={themeId} isOriginal={themeId === "default"} themeLabel={label} baseLabel={baseLabel} spanishLive={settings.spanishPublished}
          busy={busy} setBusy={setBusy} saveMedia={saveMedia} toPhoto={toPhoto}
          fail={(err, fallback) => setNote({ kind: "error", text: err instanceof Error ? err.message : fallback })}>
          {part === "candid" && themesWithCandid.length > 0 && (
            <CopyFrom key={themeId} id="media-copy-candid" label="Copy the candid photos from" from={themesWithCandid} into={label} busy={busy !== null} copying={busy === "copy-candid"} onCopy={copyCandid} />
          )}
        </MediaSections>
      ))}

      <FixedPlaceholderGroup
        definition={MEDIA_GROUPS.bigBox}
        kind="bigBox"
        photos={media.bigBox ?? []}
        inherited={base?.bigBox}
        inheritedLabel={baseLabel}
        emptyNote="No picture yet: the box shows only its words"
        themeId={themeId}
        busy={busy}
        replace={replace}
        setSlot={setSlot}
      />

      <FixedPlaceholderGroup
        definition={MEDIA_GROUPS.about}
        kind="about"
        photos={media.about}
        inherited={base?.about}
        inheritedLabel={baseLabel}
        themeId={themeId}
        busy={busy}
        replace={replace}
        setSlot={setSlot}
      />

      <MediaFold title={MEDIA_GROUPS.email.label} summary={countLine(media.email ?? [], MEDIA_GROUPS.email.slots.length, "uses the About Us photo")} where={MEDIA_GROUPS.email.where}>
        <div className={styles.slotGrid}>
          {MEDIA_GROUPS.email.slots.map((name, i) => {
            const own = media.email?.[i] ?? null;
            const fromBase = base?.email?.[i] ?? null;
            const fromAbout = media.about[0] ?? base?.about[0] ?? null;
            const inherited = fromBase ?? fromAbout;
            return (
              <Slot key={`email-${i}-${themeId}-${own?.id ?? "empty"}`} name={name} groupLabel={MEDIA_GROUPS.email.label} custom={own} inherited={inherited}
                inheritedNote={fromBase ? `Same as the ${baseLabel} theme` : ABOUT_NOTE} round builtIn={null} busy={busy === `email-${i}`}
                onReplace={(e) => replace(["email", i], own, `${MEDIA_GROUPS.email.label} · ${name}`, e)}
                onReset={() => setSlot(["email", i], null, `${MEDIA_GROUPS.email.label} · ${name} removed. ${inherited ? (fromBase ? `The email uses the ${baseLabel} theme's photo again.` : "The email uses the About Us photo again.") : "The email shows no photo."}`)}
                onDetails={(ph) => setSlot(["email", i], ph, "Photo details saved.")}
                resetLabel="Remove picture" captions={false} />
            );
          })}
        </div>
      </MediaFold>
      {note && <p className={cn(note.kind === "ok" ? styles.ok : styles.error, styles.mediaNote)} role={note.kind === "error" ? "alert" : "status"}>{note.text}</p>}
    </section>
  );
}

/** "Copy … from [theme]" into the theme being edited. */
function CopyFrom({ id, label, from, into, busy, copying, onCopy }: { id: string; label: string; from: TinyHumansTheme[]; into: string; busy: boolean; copying: boolean; onCopy: (from: TinyHumansTheme) => Promise<void> }) {
  const [picked, setPicked] = useState<TinyHumansTheme | "">("");
  return (
    <div className={styles.copyTheme}>
      <label htmlFor={id} className="chalk-soft">{label}</label>
      <select id={id} className={styles.input} value={picked} disabled={busy} onChange={(e) => setPicked(e.target.value as TinyHumansTheme | "")}>
        <option value="">Choose a theme</option>
        {from.map((t) => <option key={t} value={t}>{themes[t].label}</option>)}
      </select>
      <button type="button" className={styles.smallButton} disabled={!picked || busy} onClick={async () => { if (picked) await onCopy(picked); setPicked(""); }}>{copying ? "Copying…" : `Copy into ${into}`}</button>
    </div>
  );
}

function FixedPlaceholderGroup({ definition, kind, photos, inherited, inheritedNotes, inheritedLabel, emptyNote, themeId, busy, replace, setSlot }: {
  definition: { label: string; where: string; slots: string[]; order?: number[]; wide?: number[] };
  kind: "landing" | "about" | "bigBox";
  photos: (PortfolioPhoto | null)[];
  /** The Original theme's pictures (shown in empty slots of other themes). */
  inherited?: (PortfolioPhoto | null)[];
  /** Per slot: replaces "Same as the … theme" (e.g. a landing slot showing the About Us photo). */
  inheritedNotes?: (string | undefined)[];
  inheritedLabel: string;
  /** What an empty slot shows on the website, when it isn't a "photo coming soon" card. */
  emptyNote?: string;
  themeId: TinyHumansTheme;
  busy: string | null;
  replace: (path: SlotPath, current: PortfolioPhoto | null, slotName: string, e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  setSlot: (path: SlotPath, photo: PortfolioPhoto | null, okText: string) => Promise<void>;
}) {
  return (
    <MediaFold title={definition.label} summary={emptyNote && !photos.some(Boolean) && !inherited?.some(Boolean) ? "no picture yet" : countLine(photos, definition.slots.length, inherited?.some(Boolean) ? "using other photos for now" : "photo coming soon")}
      where={definition.slots.length > 1 ? `${definition.where} These photos are shown without captions.` : definition.where}>
      <div className={styles.slotGrid}>
        {(definition.order ?? definition.slots.map((_, i) => i)).map((i) => (
          <Slot
            key={`${kind}-${i}-${themeId}-${photos[i]?.id ?? "empty"}`}
            name={definition.slots[i]}
            groupLabel={definition.label}
            custom={photos[i] ?? null}
            inherited={inherited?.[i]}
            inheritedLabel={inheritedLabel}
            inheritedNote={inheritedNotes?.[i]}
            emptyNote={emptyNote}
            builtIn={null}
            wide={definition.wide?.includes(i)}
            busy={busy === `${kind}-${i}`}
            onReplace={(e) => replace([kind, i], photos[i] ?? null, `${definition.label} · ${definition.slots[i]}`, e)}
            onReset={() => setSlot([kind, i], null, `${definition.label} · ${definition.slots[i]} removed. ${inheritedNotes?.[i] ? `${inheritedNotes[i]} again.` : inherited?.[i] ? `The ${inheritedLabel} theme's picture is showing again.` : emptyNote ? `${emptyNote}.` : "The placeholder is showing again."}`)}
            onDetails={(p) => setSlot([kind, i], p, "Photo details saved.")}
            resetLabel="Remove picture"
            captions={false}
          />
        ))}
      </div>
    </MediaFold>
  );
}
