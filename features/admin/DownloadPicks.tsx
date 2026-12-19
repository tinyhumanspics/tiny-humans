"use client";

import { useState } from "react";
import { saveBigFiles, useTouchFirst, type SaveFile } from "@/features/gallery/save";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

/** Addresses are asked for a few at a time, right before they're used: OneDrive's last about an hour. */
const CHUNK = 20;

/**
 * 2 · Their picks → "Download their picks" (owner, Dec 18: his brother edits them without OneDrive). The files they
 * chose, straight from OneDrive: one zip on a computer with Chrome or Edge, otherwise one by one into Downloads.
 */
export default function DownloadPicks({ reference, folderName, ids }: { reference: string; folderName: string; ids: string[] }) {
  const phone = useTouchFirst();
  const [done, setDone] = useState<number | null>(null);
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const total = ids.length;

  async function* addresses(): AsyncGenerator<SaveFile> {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const res = await fetch("/api/admin/client-gallery/downloads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference, itemIds: ids.slice(i, i + CHUNK) }) });
      const data = (await res.json().catch(() => ({}))) as { files?: SaveFile[]; error?: string };
      if (!res.ok || !data.files) throw new Error(data.error || "Couldn't download them. Please try again.");
      yield* data.files;
    }
  }

  const download = async () => {
    setNote(null);
    try {
      const n = await saveBigFiles(addresses, {
        zipName: `${folderName} - Their picks.zip`,
        phone,
        onStart: () => setDone(0),
        onEach: setDone,
        onOneByOne: () => setNote({ kind: "ok", text: "They download one by one. If the browser asks, allow several downloads." }),
      });
      if (n !== null) setNote({ kind: "ok", text: `✓ ${n === 1 ? "1 photo" : `${n} photos`} downloaded.` });
    } catch (e) {
      setNote({ kind: "error", text: (e as Error).message || "Couldn't download them. Please try again." });
    } finally {
      setDone(null);
    }
  };

  return (
    <>
      <button type="button" className={styles.smallButton} onClick={() => void download()} disabled={done !== null}>
        {done !== null ? `Downloading ${Math.min(done + 1, total)} of ${total}…` : `Download their picks (${total})`}
      </button>
      {note && (
        <span className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </span>
      )}
    </>
  );
}
