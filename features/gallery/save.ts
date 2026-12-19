import { useSyncExternalStore } from "react";

/**
 * Saving finished photos (owner, Dec 3): on a phone the photos go to the phone's own share menu ("Save Image" puts them
 * in Photos), 10 at a time; on a computer one photo downloads as it is and several come as one zip, made in the
 * browser (client-zip). The finished video goes the same way (owner, Dec 12). The files come straight from OneDrive's short-lived download addresses, which allow this.
 */
export interface SaveFile {
  id: string;
  name: string;
  url: string;
}

const VIDEO_TYPES: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
/** The finished video's type by its name (phones need it to offer "Save Video"); null for photos. */
export const videoTypeOf = (name: string): string | null => VIDEO_TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ?? null;

const COARSE = "(pointer: coarse)";
const watchCoarse = (cb: () => void) => {
  const q = window.matchMedia(COARSE);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};
/** A phone or tablet (touch first): save through the share menu. False while the page is drawn on the server. */
export const useTouchFirst = () => useSyncExternalStore(watchCoarse, () => window.matchMedia(COARSE).matches, () => false);

/** The same name twice (photos from two section folders): "IMG_1 (2).jpg". `seen` counts the names given so far. */
export function nameOnce(seen: Map<string, number>, name: string): string {
  const n = (seen.get(name) ?? 0) + 1;
  seen.set(name, n);
  return n === 1 ? name : name.replace(/(\.[^.]+)?$/, (ext) => ` (${n})${ext}`);
}

export function uniqueNames(files: SaveFile[]): SaveFile[] {
  const seen = new Map<string, number>();
  return files.map((f) => ({ ...f, name: nameOnce(seen, f.name) }));
}

export async function toFiles(files: SaveFile[]): Promise<File[]> {
  return Promise.all(
    files.map(async (f) => {
      const res = await fetch(f.url);
      if (!res.ok) throw new Error(`download ${res.status}`);
      const blob = await res.blob();
      return new File([blob], f.name, { type: videoTypeOf(f.name) ?? (blob.type || "image/jpeg") });
    }),
  );
}

function saveBlob(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Several photos as one zip (one file at a time, so a big gallery never waits on 40 downloads at once). */
export async function downloadZip(files: SaveFile[], zipName: string): Promise<void> {
  const { downloadZip: zip } = await import("client-zip");
  async function* entries() {
    for (const f of uniqueNames(files)) yield { name: f.name, input: await fetch(f.url) };
  }
  saveBlob(await zip(entries()).blob(), `${zipName}.zip`);
}

/** The finished video on a computer (or too big for the share menu): the browser downloads it from OneDrive by itself. */
export function downloadStraight(file: SaveFile): void {
  const a = document.createElement("a");
  a.href = file.url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
}

/** Without a share menu (or when it refuses): each photo as a plain download. */
export function downloadEach(files: File[]): void {
  for (const f of files) saveBlob(f, f.name);
}

/** Without one zip, each big file downloads by itself; a short gap keeps the browser from dropping some. */
const GAP_MS = 1200;
type Writable = WritableStream<Uint8Array>;
type SavePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{ createWritable: () => Promise<Writable> }>;
/** Chrome and Edge on a computer: save one zip straight to the disk, as big as it needs to be. */
const savePicker = () => (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Big files (RAW photos: a session can be several GB) that must never wait in the browser's memory: on a computer with
 * Chrome or Edge they're written into one zip on the disk as they arrive; elsewhere each file downloads by itself, one
 * after another, straight from OneDrive. Call it right from the tap (the save box must open while the tap still
 * counts). `files` asks for the addresses a few at a time. Returns how many were saved, or null when they closed the
 * save box. Used by the family's "Your original files" and the owner area's "Download their picks" (owner, Dec 18).
 */
export async function saveBigFiles(
  files: () => AsyncGenerator<SaveFile>,
  o: { zipName: string; phone: boolean; onStart: () => void; onEach: (n: number) => void; onOneByOne?: () => void },
): Promise<number | null> {
  const picker = o.phone ? undefined : savePicker();
  let out: Writable | null = null;
  if (picker) {
    try {
      out = await (await picker({ suggestedName: o.zipName, types: [{ description: "Zip", accept: { "application/zip": [".zip"] } }] })).createWritable();
    } catch (e) {
      if ((e as Error).name === "AbortError") return null;
    }
  }
  o.onStart();
  let n = 0;
  if (out) {
    const { downloadZip: zip } = await import("client-zip");
    const seen = new Map<string, number>();
    async function* entries() {
      for await (const f of files()) {
        yield { name: nameOnce(seen, f.name), input: await fetch(f.url) };
        o.onEach(++n);
      }
    }
    const body = zip(entries()).body;
    if (!body) throw new Error("zip");
    await body.pipeTo(out);
  } else {
    o.onOneByOne?.();
    for await (const f of files()) {
      downloadStraight(f);
      o.onEach(++n);
      await sleep(GAP_MS);
    }
  }
  return n;
}
