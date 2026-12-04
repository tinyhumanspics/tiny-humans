"use client";

import { useEffect, useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView } from "@/lib/gallery/types";
import type { Lead } from "@/lib/leads/types";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

/* Client gallery (brief 09): the Settings switch and the family's folder and gallery on their card. */

type Note = { kind: "ok" | "error"; text: string } | null;
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });

/** /admin → Settings: "Client gallery" on/off. Off = Pixieset as today. */
export function GallerySwitch({ api }: { api: AdminApi }) {
  const [state, setState] = useState<{ enabled: boolean; databaseConfigured: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => {
    api.getGallerySwitch().then(setState).catch((e: unknown) => setNote({ kind: "error", text: message(e, "Couldn't load the switch.") }));
  }, [api]);
  const change = async () => {
    if (!state) return;
    setBusy(true);
    setNote(null);
    try {
      const next = await api.setGallerySwitch(!state.enabled);
      setState(next);
      setNote({ kind: "ok", text: next.enabled ? "Client gallery is on." : "Client gallery is off. Pixieset works as before." });
    } catch (e) {
      setNote({ kind: "error", text: message(e, "Couldn't save. Please try again.") });
    } finally {
      setBusy(false);
    }
  };
  const on = state?.enabled ?? false;
  return (
    <>
      <h2 className={cn(styles.h2, "chalk")}>Client gallery</h2>
      <ChalkBox className={styles.publicationCard} seed={961} wobble={2.2} strokeWidth={2.2} color={on ? "var(--sun-yellow)" : "var(--chalk-white)"}>
        <div className={styles.publicationHead}>
          <div>
            <p className={cn(styles.publicationState, on ? styles.publicationLive : "", "chalk")}>{state ? (on ? "On" : "Off") : "…"}</p>
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              {on
                ? "Families get their photos on tinyhumans.photography/gallery. Families already on Pixieset keep their Pixieset links."
                : "Families get Pixieset links, as today. Each new booking still gets its folder in OneDrive → Tiny Humans/Clients."}
            </p>
          </div>
          <ChalkButton variant={on ? "outline" : "solid"} onClick={change} disabled={busy || !state?.databaseConfigured} seed={962}>
            {busy ? "Saving…" : on ? "Turn the client gallery off" : "Turn the client gallery on"}
          </ChalkButton>
        </div>
        {state && !state.databaseConfigured && <p className={cn(styles.hintSmall, "chalk-soft")}>The switch needs the database.</p>}
        {note && (
          <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
            {note.text}
          </p>
        )}
      </ChalkBox>
    </>
  );
}

const photos = (n: number) => (n === 0 ? "No photos yet. Drop the sneak peek pictures in this folder." : `${n} ${n === 1 ? "photo" : "photos"} found`);

function limitHint(l: AdminGalleryView["limit"]): string {
  if (l.full) return "They bought the full gallery: you edit every photo in Sneak peek, and they don't choose.";
  if (l.extras) return `${l.total - l.extras} + ${l.extras} extra ${l.extras === 1 ? "photo" : "photos"} they bought = ${l.total}. Extra photos they buy are always added on top of your number.`;
  return `${l.owner === null ? `Their bundle's ${l.bundle ?? l.total}` : `Your number (their bundle has ${l.bundle ?? "no number"})`}. Extra photos they buy are added on top automatically. The email and their gallery use it.`;
}

/**
 * The family's card, "After the Session": their OneDrive folder; with the switch on, the sneak peek (folder, photo
 * count, how many they can choose, the watermark, "Email the sneak peek") and their picks. `peek` is the card's own
 * send flow (its "the session hasn't happened yet" check and its error line); `onMode` tells the card to hide the
 * Pixieset sneak peek box; `onLead` refreshes the card after an action.
 */
export function ClientGalleryBoxes({
  lead,
  api,
  onMode,
  onLead,
  peek,
}: {
  lead: Lead;
  api: AdminApi;
  onMode: (galleryMode: boolean) => void;
  onLead: (lead: Lead) => void;
  peek: { can: boolean; busy: boolean; send: (fn: () => Promise<Lead>) => void };
}) {
  const [view, setView] = useState<ClientGalleryView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [choices, setChoices] = useState<ClientFolderChoice[] | null>(null);
  const [picked, setPicked] = useState("");
  const [picking, setPicking] = useState(false);
  const [limitText, setLimitText] = useState("");
  const id = `folder-${lead.reference}`;

  const show = (v: ClientGalleryView) => {
    setView(v);
    setLimitText(v.gallery?.limit.owner != null ? String(v.gallery.limit.owner) : "");
    onMode(Boolean(v.enabled && v.gallery && (v.folder.state === "made" || v.folder.state === "linked")));
  };
  useEffect(() => {
    let live = true;
    api
      .clientGallery(lead.reference)
      .then((v) => live && show(v))
      .catch((e: unknown) => live && setLoadError(message(e, "Please try again later.")));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads once per family
  }, [api, lead.reference]);

  const run = async (what: string, fn: () => Promise<ClientGalleryView | { view: ClientGalleryView; lead: Lead }>, ok: string) => {
    setBusy(what);
    setNote(null);
    try {
      const r = await fn();
      if ("view" in r) {
        show(r.view);
        onLead(r.lead);
      } else show(r);
      setPicking(false);
      setNote({ kind: "ok", text: ok });
    } catch (e) {
      setNote({ kind: "error", text: message(e, "Something went wrong. Please try again.") });
    } finally {
      setBusy(null);
    }
  };
  const openPicker = async () => {
    if (picking) return setPicking(false);
    setPicking(true);
    if (choices) return;
    setBusy("list");
    try {
      setChoices(await api.clientFolders());
    } catch (e) {
      setNote({ kind: "error", text: message(e, "Couldn't list the folders.") });
    } finally {
      setBusy(null);
    }
  };
  const saveLimit = () => {
    const value = limitText.trim() ? Number(limitText.trim()) : null;
    if (value !== null && !(Number.isInteger(value) && value >= 1 && value <= 500)) return setNote({ kind: "error", text: "Type a number from 1 to 500, or leave it empty for their bundle's number." });
    return run("limit", () => api.galleryAction(lead.reference, { action: "limit", value }), value === null ? "Back to their bundle's number." : `Saved: they can choose ${value}.`);
  };

  const f = view?.folder;
  const g = view?.gallery ?? null;
  const hasFolder = f?.state === "made" || f?.state === "linked";
  const sent = g?.picks.filter((p) => p.sent) ?? [];
  const missingCopies = g?.picksFolder?.count != null && g.picksFolder.count < sent.length;
  const limitDirty = (limitText.trim() || null) !== (g?.limit.owner != null ? String(g.limit.owner) : null);
  return (
    <div className={styles.ownerBookForm}>
      <div className={styles.adminReschedule}>
        <p className={cn(styles.h3, "chalk-soft")}>Client folder</p>
        {!view && <p className={cn(styles.hintSmall, "chalk-soft")}>{loadError ? `Couldn't check the folder: ${loadError}` : "Checking OneDrive…"}</p>}
        {f && hasFolder && (
          <>
            <p className={cn(styles.hintSmall, "chalk-soft")}>{f.state === "made" ? "✓ Made when the booking was confirmed" : "✓ Linked to a folder in OneDrive"}</p>
            <p className={cn(styles.leadMeta, "chalk-soft")}>OneDrive › Tiny Humans/Clients/{f.name}</p>
            <ul className={styles.historyList} aria-label={`Folders inside ${f.name}`}>
              <li><b className="chalk-soft">Sneak peek</b></li>
              <li><b className="chalk-soft">Finished pictures</b></li>
              {g?.picksFolder && <li><b className="chalk-soft">Their picks</b></li>}
            </ul>
            {f.webUrl && (
              <p className={styles.contactActions}>
                <a className={styles.smallButton} href={f.webUrl} target="_blank" rel="noopener noreferrer">Open in OneDrive</a>
              </p>
            )}
          </>
        )}
        {f && !hasFolder && (
          <>
            {f.state === "none" ? (
              <p className={cn(styles.hintSmall, "chalk-soft")}>No folder yet: families booked before the client gallery don&apos;t have one.</p>
            ) : (
              <>
                <p className={cn(styles.error, "chalk-soft")}>{f.state === "gone" ? "The folder is gone." : "Folder not made yet."}</p>
                <p className={cn(styles.hintSmall, "chalk-soft")}>{f.error}</p>
              </>
            )}
            {view?.connected && (
              <p className={styles.contactActions}>
                <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("make", () => api.makeClientFolder(lead.reference), "Folder made, with Sneak peek and Finished pictures inside.")}>
                  {busy === "make" ? "Making it…" : "Make it now"}
                </button>
              </p>
            )}
          </>
        )}
        {f && hasFolder && f.error && <p className={cn(styles.hintSmall, "chalk-soft")}>{f.error}</p>}
      </div>

      {view?.enabled && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>1 · Sneak peek</p>
          <p className={cn(styles.leadMeta, "chalk-soft")}>{hasFolder ? `Folder: Clients/${f!.name}/Sneak peek` : "No folder yet."}</p>
          <p className={styles.contactActions}>
            {hasFolder && f!.peek?.webUrl && (
              <a className={styles.smallButton} href={f!.peek.webUrl} target="_blank" rel="noopener noreferrer">Open in OneDrive</a>
            )}
            {view.connected && (
              <button type="button" className={styles.smallButton} aria-expanded={picking} aria-controls={`${id}-list`} disabled={busy === "link"} onClick={openPicker}>
                {hasFolder ? "Change folder" : "Pick a folder"}
              </button>
            )}
          </p>
          {picking && (
            <div id={`${id}-list`} className={styles.offerBox} role="radiogroup" aria-label="Their folder in Tiny Humans/Clients">
              <p className={cn(styles.label, "chalk-soft")}>Tiny Humans/Clients</p>
              {busy === "list" && <p className={cn(styles.hintSmall, "chalk-soft")}>Loading the folders…</p>}
              {choices?.length === 0 && <p className={cn(styles.hintSmall, "chalk-soft")}>No folders there yet.</p>}
              {choices?.map((c) => (
                <label key={c.id} className={styles.toggle}>
                  <input type="radio" name={`${id}-pick`} value={c.id} checked={picked === c.id} onChange={() => setPicked(c.id)} />
                  <span className="chalk-soft">{c.name}</span>
                </label>
              ))}
              <div className={styles.photoBarRight}>
                <button type="button" className={styles.smallButton} disabled={!picked || busy !== null} onClick={() => run("link", () => api.linkClientFolder(lead.reference, picked), "Folder linked. Sneak peek and Finished pictures are inside it.")}>
                  {busy === "link" ? "Linking…" : "Use this folder"}
                </button>
              </div>
            </div>
          )}
          {hasFolder && <p className={cn(styles.leadLine, "chalk-soft")}>{f!.peek?.count == null ? "Couldn't count the photos right now." : photos(f!.peek.count)}</p>}
          {hasFolder && g && (
            <>
              <label htmlFor={`${id}-limit`} className={cn(styles.label, "chalk-soft")}>Photos they can choose</label>
              <input id={`${id}-limit`} className={styles.input} inputMode="numeric" maxLength={3} autoComplete="off" placeholder={String(g.limit.bundle ?? g.limit.total)} value={limitText} onChange={(e) => setLimitText(e.target.value.replace(/\D/g, ""))} />
              <p className={cn(styles.hintSmall, "chalk-soft")}>{limitHint(g.limit)}</p>
              {limitDirty && (
                <p className={styles.contactActions}>
                  <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={saveLimit}>{busy === "limit" ? "Saving…" : "Save the number"}</button>
                </p>
              )}
              <label className={styles.toggle}>
                <input type="checkbox" checked={g.watermark} disabled={busy !== null} onChange={(e) => run("watermark", () => api.galleryAction(lead.reference, { action: "watermark", on: e.target.checked }), e.target.checked ? "Watermark on." : "Watermark off: their sneak peek shows plain photos (still no downloads).")} />
                <span className="chalk-soft">Watermark in the middle</span>
              </label>
              {g.sneakPeekSentAt && <p className={cn(styles.hintSmall, "chalk-soft")}>✓ Sneak peek emailed {day(g.sneakPeekSentAt)}.</p>}
              {peek.can && (
                <p className={styles.contactActions}>
                  <button
                    type="button"
                    className={styles.smallButton}
                    disabled={peek.busy || busy !== null || limitDirty}
                    onClick={() =>
                      peek.send(async () => {
                        const r = await api.galleryAction(lead.reference, { action: "sneak-peek" });
                        show(r.view);
                        return r.lead;
                      })
                    }
                  >
                    {peek.busy ? "Sending…" : lead.after?.sessionDone ? "Try again: email the sneak peek" : "Email the sneak peek"}
                  </button>
                </p>
              )}
              {peek.can && <p className={cn(styles.hintSmall, "chalk-soft")}>Sends the thank-you with &ldquo;choose your {g.limit.total} favorites&rdquo;; the button opens their gallery.</p>}
            </>
          )}
        </div>
      )}

      {view?.enabled && hasFolder && g && g.stage !== "new" && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>2 · Their picks</p>
          <p className={cn(styles.leadLine, "chalk-soft")}>
            {g.limit.full
              ? "Full gallery bought: they don't choose."
              : g.picks.length
                ? `${g.picks.length} of ${g.limit.total} chosen${sent.length === g.picks.length ? (g.picksSentAt ? `, sent ${day(g.picksSentAt)}` : ", sent") : `, ${sent.length} sent`}`
                : "No picks yet."}
          </p>
          {g.picks.length > 0 && (
            <div className={styles.slotTags}>
              {g.picks.slice(0, 12).map((p) => (
                // eslint-disable-next-line @next/next/no-img-element -- a private OneDrive thumbnail, owner only
                <img key={p.id} className={styles.rolePickThumb} src={`/api/admin/client-gallery/photo/${encodeURIComponent(p.id)}`} alt={p.name} loading="lazy" />
              ))}
              {g.picks.length > 12 && <span className={cn(styles.hintSmall, "chalk-soft")}>+{g.picks.length - 12} more</span>}
            </div>
          )}
          {g.picksFolder && (
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              {missingCopies ? `${g.picksFolder.count} of ${sent.length} copied into OneDrive › Clients/${f!.name}/Their picks so far.` : `✓ Copied into OneDrive › Clients/${f!.name}/Their picks`}
            </p>
          )}
          <p className={styles.contactActions}>
            {g.picksFolder?.webUrl && (
              <a className={styles.smallButton} href={g.picksFolder.webUrl} target="_blank" rel="noopener noreferrer">Open Their picks</a>
            )}
            {sent.length > 0 && (missingCopies || !g.picksFolder) && (
              <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("copy", () => api.galleryAction(lead.reference, { action: "copy" }), "Copying into Their picks. OneDrive takes a few seconds.")}>
                {busy === "copy" ? "Copying…" : "Copy again"}
              </button>
            )}
            <button type="button" className={styles.smallButton} disabled={busy !== null || !sent.length} onClick={() => run("unlock", () => api.galleryAction(lead.reference, { action: "unlock" }), "Picks unlocked. They can change them and send again.")}>
              {busy === "unlock" ? "Unlocking…" : "Unlock picks"}
            </button>
          </p>
          <p className={cn(styles.hintSmall, "chalk-soft")}>When they send their picks, the site copies those photos into a &ldquo;Their picks&rdquo; folder in their OneDrive folder. On your Mac, open it and drag them into Photoshop.</p>
        </div>
      )}
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
