"use client";

import { useState } from "react";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import type { FamilyGallery } from "@/lib/gallery/types";
import type en from "@/messages/en.json";
import { saveBigFiles, useTouchFirst, type SaveFile } from "./save";
import styles from "./Gallery.module.css";

type M = typeof en.gallery;
/** Addresses are asked for a few at a time, right before they're used: OneDrive's last about an hour. */
const CHUNK = 20;

/**
 * "Your original files" (owner, Dec 15): once the owner lets a family download their sneak peek (they bought the RAW
 * files), one box with "Download all" (saveBigFiles: one zip on the disk, or one file at a time).
 */
export default function Originals({
  g,
  m,
  call,
  say,
  preview,
  onLocked,
}: {
  g: FamilyGallery;
  m: M;
  call: (url: string, init: RequestInit) => Promise<unknown>;
  say: (text: string) => void;
  /** The owner's "See what they see": the button shows this note instead of downloading. */
  preview?: string;
  /** Their balance isn't paid and they pay first (owner, Dec 26): the button asks them to pay instead. */
  onLocked?: () => void;
}) {
  const phone = useTouchFirst();
  const [done, setDone] = useState<number | null>(null);
  if (!g.originals) return null;
  const ids = g.photos.map((p) => p.id);
  const total = ids.length;
  const busy = done !== null;

  async function* addresses(): AsyncGenerator<SaveFile> {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { files } = (await call(`/api/gallery/${g.id}/downloads`, { method: "POST", body: JSON.stringify({ itemIds: ids.slice(i, i + CHUNK) }) })) as { files: SaveFile[] };
      yield* files;
    }
  }

  const downloadAll = async () => {
    if (preview) return say(preview);
    if (onLocked) return onLocked();
    try {
      const n = await saveBigFiles(addresses, {
        zipName: `${m.zipName} - ${g.babyName ? `Baby ${g.babyName}` : g.parentName} - RAW.zip`,
        phone,
        onStart: () => setDone(0),
        onEach: setDone,
        onOneByOne: () => say(m.origAsk),
      });
      if (n !== null) say(fill(m.origDone, { n: String(n) }));
    } catch (e) {
      if ((e as Error).message !== "signed_out") say(m.dlFail);
    } finally {
      setDone(null);
    }
  };

  return (
    <ChalkBox className={cn(styles.msg, styles.payBar)} seed={63} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
      <div>
        <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.origH}</h2>
        <p>{fill(m.origP, { n: String(total) })}</p>
        {g.originals.raw && <p>{m.origRaw}</p>}
        {phone && <p>{m.origPhone}</p>}
        {busy && (
          <p role="status" aria-live="polite">
            {fill(m.origProg, { a: String(Math.min(done + 1, total)), b: String(total) })}
          </p>
        )}
      </div>
      <ChalkButton variant="solid" seed={64} onClick={() => void downloadAll()} disabled={busy}>
        {fill(m.origB, { n: String(total) })}
      </ChalkButton>
    </ChalkBox>
  );
}
