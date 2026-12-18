"use client";

import { useState } from "react";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import type { FamilyGallery } from "@/lib/gallery/types";
import type en from "@/messages/en.json";
import { downloadStraight, nameOnce, useTouchFirst, type SaveFile } from "./save";
import styles from "./Gallery.module.css";

type M = typeof en.gallery;
/** Addresses are asked for a few at a time, right before they're used: OneDrive's last about an hour. */
const CHUNK = 20;
/** Without one zip, each file downloads by itself; a short gap keeps the browser from dropping some. */
const GAP_MS = 1200;

type Writable = WritableStream<Uint8Array>;
type SavePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{ createWritable: () => Promise<Writable> }>;
/** Chrome and Edge on a computer: save one zip straight to the disk, as big as it needs to be. */
const savePicker = () => (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * "Your original files" (owner, Dec 15): once the owner lets a family download their sneak peek (they bought the RAW
 * files), one box with "Download all". RAW files are big (a session can be several GB), so they never wait in the
 * browser's memory: on a computer with Chrome or Edge they're written into one zip on the disk as they arrive;
 * elsewhere each file downloads by itself, one after another, straight from OneDrive.
 */
export default function Originals({
  g,
  m,
  call,
  say,
  preview,
}: {
  g: FamilyGallery;
  m: M;
  call: (url: string, init: RequestInit) => Promise<unknown>;
  say: (text: string) => void;
  /** The owner's "See what they see": the button shows this note instead of downloading. */
  preview?: string;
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
    // the save box must open right away, while the tap still counts
    const picker = phone ? undefined : savePicker();
    let out: Writable | null = null;
    if (picker) {
      try {
        out = await (await picker({ suggestedName: `${m.zipName} - ${g.babyName ? `Baby ${g.babyName}` : g.parentName} - RAW.zip`, types: [{ description: "Zip", accept: { "application/zip": [".zip"] } }] })).createWritable();
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    setDone(0);
    let n = 0;
    try {
      if (out) {
        const { downloadZip } = await import("client-zip");
        const seen = new Map<string, number>();
        async function* entries() {
          for await (const f of addresses()) {
            yield { name: nameOnce(seen, f.name), input: await fetch(f.url) };
            setDone(++n);
          }
        }
        const body = downloadZip(entries()).body;
        if (!body) throw new Error("zip");
        await body.pipeTo(out);
      } else {
        say(m.origAsk);
        for await (const f of addresses()) {
          downloadStraight(f);
          setDone(++n);
          await sleep(GAP_MS);
        }
      }
      say(fill(m.origDone, { n: String(n) }));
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
