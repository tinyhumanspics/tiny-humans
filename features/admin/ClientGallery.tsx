"use client";

import { useEffect, useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import type { ClientFolderChoice, ClientGalleryView } from "@/lib/gallery/types";
import type { Lead } from "@/lib/leads/types";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

/* Client gallery (brief 09): the Settings switch and the family's OneDrive folder on their card. */

type Note = { kind: "ok" | "error"; text: string } | null;
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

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

/** The family's card, "After the Session": their OneDrive folder, and (switch on) the sneak peek folder. */
export function ClientGalleryBoxes({ lead, api }: { lead: Lead; api: AdminApi }) {
  const [view, setView] = useState<ClientGalleryView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"make" | "link" | "list" | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [choices, setChoices] = useState<ClientFolderChoice[] | null>(null);
  const [picked, setPicked] = useState("");
  const [picking, setPicking] = useState(false);
  const id = `folder-${lead.reference}`;

  useEffect(() => {
    let live = true;
    api
      .clientGallery(lead.reference)
      .then((v) => live && setView(v))
      .catch((e: unknown) => live && setLoadError(message(e, "Please try again later.")));
    return () => {
      live = false;
    };
  }, [api, lead.reference]);

  const run = async (what: "make" | "link", fn: () => Promise<ClientGalleryView>, ok: string) => {
    setBusy(what);
    setNote(null);
    try {
      setView(await fn());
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

  const f = view?.folder;
  const hasFolder = f?.state === "made" || f?.state === "linked";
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
