import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { isRaw, photoRef } from "@/lib/gallery/names";
import { developed, findPreview } from "@/lib/gallery/raw";

/** A tiny Sony-style RAW file: two directories, the first with the big camera JPEG and the orientation. */
function rawFile(jpeg: Buffer, orientation: number): Buffer {
  const dir = (entries: [tag: number, type: number, value: number][], next: number) => {
    const b = Buffer.alloc(2 + entries.length * 12 + 4);
    b.writeUInt16LE(entries.length, 0);
    entries.forEach(([tag, type, value], i) => {
      const o = 2 + i * 12;
      b.writeUInt16LE(tag, o);
      b.writeUInt16LE(type, o + 2);
      b.writeUInt32LE(1, o + 4);
      if (type === 3) b.writeUInt16LE(value, o + 8);
      else b.writeUInt32LE(value, o + 8);
    });
    b.writeUInt32LE(next, 2 + entries.length * 12);
    return b;
  };
  const head = Buffer.from([0x49, 0x49, 42, 0, 8, 0, 0, 0]);
  const size0 = 2 + 3 * 12 + 4;
  const size1 = 2 + 2 * 12 + 4;
  const at = 8 + size0 + size1;
  return Buffer.concat([head, dir([[0x0112, 3, orientation], [0x0201, 4, at], [0x0202, 4, jpeg.length]], 8 + size0), dir([[0x0201, 4, at], [0x0202, 4, 10]], 0), jpeg, Buffer.alloc(500)]);
}

describe("RAW photos in the sneak peek (owner, Dec 13)", () => {
  test("knows a RAW file by its name", () => {
    expect(["DSC03446.ARW", "a.cr2", "b.DNG"].every(isRaw)).toBe(true);
    expect(["DSC03446.jpg", "ARW", "x.arw.jpg", "movie.mp4"].some(isRaw)).toBe(false);
  });

  test("finds the camera's JPEG inside and turns it the right way up", async () => {
    const jpeg = await sharp({ create: { width: 162, height: 108, channels: 3, background: "#884422" } }).jpeg().toBuffer();
    const file = rawFile(jpeg, 8);
    const found = findPreview(file)!;
    expect(file.subarray(found.at, found.at + found.length).equals(jpeg)).toBe(true);
    expect(found.turn).toBe(270);
    const meta = await sharp(await developed(jpeg, found.turn, 81)).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([54, 81, "jpeg"]);
    // a piece cut short still says where the JPEG is, so the rest can be asked for
    expect(findPreview(file.subarray(0, 60))).toMatchObject({ at: found.at, length: jpeg.length });
    expect(findPreview(jpeg)).toBeNull();
    expect(findPreview(Buffer.from("not a photo"))).toBeNull();
  });
});

describe("the number under each sneak peek photo (owner, Dec 18)", () => {
  test("is the file name without its ending", () => {
    expect(["DSC01234.ARW", "IMG_0042.jpg", "Baby Camille 7.JPEG", "photo.tiff"].map(photoRef)).toEqual(["DSC01234", "IMG_0042", "Baby Camille 7", "photo"]);
  });
  test("keeps a name without an ending, and a name that is only an ending", () => {
    expect(["DSC01234", ".ARW", "a.b.jpg"].map(photoRef)).toEqual(["DSC01234", ".ARW", "a.b"]);
  });
});
