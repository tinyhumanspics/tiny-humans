import sharp from "sharp";

/**
 * Camera RAW files in the sneak peek (owner, Dec 13: "we will always show RAW photos first"). No browser opens a RAW
 * file, but every RAW carries the JPEG the camera made for its own screen (1616×1080 on our Sony), near the start of the
 * file. That is what families see: the first piece of the file is read, never all of it, and nothing new is saved.
 */

/** Where the camera's JPEG is in a TIFF-style RAW file (ARW, NEF, DNG…) and how far to turn it; null when there's none. */
export function findPreview(head: Buffer): { at: number; length: number; turn: number } | null {
  const little = head.toString("latin1", 0, 2) === "II";
  if (!little && head.toString("latin1", 0, 2) !== "MM") return null;
  const u16 = (o: number) => (little ? head.readUInt16LE(o) : head.readUInt16BE(o));
  const u32 = (o: number) => (little ? head.readUInt32LE(o) : head.readUInt32BE(o));
  let best: { at: number; length: number } | null = null;
  let orientation = 1;
  try {
    let dir = u32(4);
    for (let n = 0; dir && n < 8; n++) {
      const count = u16(dir);
      let at = 0;
      let length = 0;
      for (let i = 0; i < count; i++) {
        const entry = dir + 2 + i * 12;
        const tag = u16(entry);
        if (tag === 0x0112 && n === 0) orientation = u16(entry + 8);
        if (tag === 0x0201) at = u32(entry + 8);
        if (tag === 0x0202) length = u32(entry + 8);
      }
      if (at && length > (best?.length ?? 0)) best = { at, length };
      dir = u32(dir + 2 + count * 12);
    }
  } catch {
    // a directory past the piece we read: what was found so far is enough
  }
  return best && { ...best, turn: { 3: 180, 6: 90, 8: 270 }[orientation] ?? 0 };
}

/** The camera's JPEG the right way up, no bigger than `longSide`. */
export const developed = (jpeg: Buffer, turn: number, longSide: number): Promise<Buffer> =>
  sharp(jpeg, { failOn: "none" }).rotate(turn).resize({ width: longSide, height: longSide, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer();
