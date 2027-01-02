import { deflateSync } from "node:zlib";

/**
 * A small PDF writer for our own documents (signed waivers): Letter pages, wrapped text in the PDF's built-in Helvetica
 * (nothing to embed or install), "Yes / No" tags and a JPEG. Text flows down and starts a new page when it runs out.
 */
const PAGE = { width: 612, height: 792, side: 54, top: 50, bottom: 58 };
/** Adobe's Helvetica widths for characters 32 to 126, in 1/1000 of the font size. */
const REGULAR = "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584".split(",").map(Number);
const BOLD = "278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584".split(",").map(Number);
/** The other characters our texts use: [Windows-1252 byte, regular width, bold width]. */
const EXTRA: Record<string, [number, number, number]> = {
  "’": [0x92, 222, 278], "‘": [0x91, 222, 278], "“": [0x93, 333, 500], "”": [0x94, 333, 500], "–": [0x96, 556, 556], "—": [0x97, 1000, 1000],
  "•": [0x95, 350, 350], "…": [0x85, 1000, 1000], "¡": [0xa1, 333, 333], "¿": [0xbf, 611, 611], "·": [0xb7, 278, 278], "©": [0xa9, 737, 737],
};

export type Color = readonly [number, number, number];
const INK: Color = [0.13, 0.13, 0.13];
const WHITE: Color = [1, 1, 1];
const unmarked = (ch: string) => ch.normalize("NFD").replace(/\p{M}/gu, "");

/** One character's byte and width. An accented letter is as wide as the plain one; a character Helvetica doesn't have loses its accent, or becomes "?". */
function glyph(ch: string, bold: boolean): [number, number] {
  const code = ch.codePointAt(0)!;
  const widths = bold ? BOLD : REGULAR;
  if (code >= 32 && code <= 126) return [code, widths[code - 32]];
  const extra = EXTRA[ch];
  if (extra) return [extra[0], extra[bold ? 2 : 1]];
  if (code === 0xa0) return [32, widths[0]];
  const plain = unmarked(ch).charCodeAt(0);
  const known = plain >= 32 && plain <= 126;
  if (code > 0xa0 && code <= 0xff) return [code, known ? widths[plain - 32] : 600];
  return known ? [plain, widths[plain - 32]] : [63, widths[63 - 32]];
}

export const textWidth = (s: string, size: number, bold = false) => [...s].reduce((n, ch) => n + glyph(ch, bold)[1], 0) * (size / 1000);

/** The lines a text takes at this width (a word longer than the line is cut). */
export function wrap(s: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of s.split(/\s+/).filter(Boolean)) {
    if (line && textWidth(`${line} ${word}`, size, bold) <= width) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (textWidth(word, size, bold) > width) {
      let n = word.length - 1;
      while (n > 1 && textWidth(word.slice(0, n), size, bold) > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}

const n = (v: number) => String(Math.round(v * 100) / 100);
const rgb = (c: Color, op: "rg" | "RG") => `${c.map(n).join(" ")} ${op}`;
/** A text as the PDF writes it: its bytes, as hex (nothing to escape). */
const hex = (s: string, bold: boolean) => `<${[...s].map((ch) => glyph(ch, bold)[0].toString(16).padStart(2, "0")).join("")}>`;

export interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: Color;
  /** Space above it. */
  gap?: number;
  indent?: number;
  /** Drawn left of the first line ("•"). */
  mark?: string;
}

export class PdfWriter {
  readonly width = PAGE.width - PAGE.side * 2;
  private pages: string[][] = [[]];
  private images: { jpeg: Buffer; width: number; height: number }[] = [];
  private y = PAGE.top;

  /** `title`: the window's title; `footer`: at the bottom of every page, before "Page 1 of 2". */
  constructor(private readonly title: string, private readonly footer: string) {}

  private put(op: string) {
    this.pages.at(-1)!.push(op);
  }
  private write(s: string, x: number, y: number, size: number, bold: boolean, color: Color) {
    this.put(`BT /${bold ? "B" : "R"} ${n(size)} Tf ${rgb(color, "rg")} ${n(x)} ${n(PAGE.height - y)} Td ${hex(s, bold)} Tj ET`);
  }
  /** Starts a new page when there isn't this much room left. */
  need(height: number) {
    if (this.y + height <= PAGE.height - PAGE.bottom) return;
    this.pages.push([]);
    this.y = PAGE.top;
  }
  space(height: number) {
    this.y += height;
  }

  text(s: string, { size = 10, bold = false, color = INK, gap = 0, indent = 0, mark }: TextStyle = {}, width = this.width - indent) {
    const step = size * 1.38;
    this.y += gap;
    wrap(s, width, size, bold).forEach((line, i) => {
      this.need(step);
      const at = this.y + size;
      if (i === 0 && mark) this.write(mark, PAGE.side + indent - 11, at, size, bold, color);
      this.write(line, PAGE.side + indent, at, size, bold, color);
      this.y += step;
    });
  }

  /** A heading stays with the first lines under it. */
  heading(s: string, size = 13) {
    this.need(size * 1.38 + 52);
    this.text(s, { size, bold: true, gap: 13 });
    this.space(3);
  }

  /** A filled bar across the page with a big line in it. */
  banner(s: string, fill: Color) {
    const lines = wrap(s, this.width - 28, 14, true);
    const height = lines.length * 19 + 15;
    this.need(height);
    this.put(`${rgb(fill, "rg")} ${PAGE.side} ${n(PAGE.height - this.y - height)} ${this.width} ${n(height)} re f`);
    lines.forEach((line, i) => this.write(line, PAGE.side + 14, this.y + 21 + i * 19, 14, true, WHITE));
    this.y += height;
  }

  /** A short label on the left, its answer on the right, a thin line under it. */
  row(label: string, value: string) {
    const left = 168;
    const lines = wrap(value, this.width - left, 10, true);
    const height = lines.length * 14 + 7;
    this.need(height);
    this.write(label, PAGE.side, this.y + 14, 10, false, [0.4, 0.4, 0.4]);
    lines.forEach((line, i) => this.write(line, PAGE.side + left, this.y + 14 + i * 14, 10, true, INK));
    this.y += height;
    this.rule();
  }

  rule() {
    this.put(`${rgb([0.85, 0.85, 0.85], "RG")} 0.6 w ${PAGE.side} ${n(PAGE.height - this.y)} m ${PAGE.side + this.width} ${n(PAGE.height - this.y)} l S`);
  }

  /** A choice with its answer in a colored tag on the right (`tag` null = the words alone); `detail` in small letters under it. */
  choice(s: string, tag: { text: string; fill: Color } | null, { detail, bold = false }: { detail?: string; bold?: boolean } = {}) {
    const w = tag ? textWidth(tag.text, 9, true) + 16 : 0;
    const width = this.width - Math.max(96, w + 14);
    const lines = wrap(s, width, 10, bold).length * 13.8 + (detail ? wrap(detail, width, 8.5).length * 11.73 : 0);
    this.need(lines + 11);
    this.y += 5;
    if (tag) {
      const x = PAGE.side + this.width - w;
      this.put(`${rgb(tag.fill, "rg")} ${n(x)} ${n(PAGE.height - this.y - 15)} ${n(w)} 15 re f`);
      this.write(tag.text, x + 8, this.y + 10.7, 9, true, WHITE);
    }
    this.text(s, { bold }, width);
    if (detail) this.text(detail, { size: 8.5, color: [0.4, 0.4, 0.4] }, width);
    this.y += 6;
    this.rule();
  }

  image(img: { jpeg: Buffer; width: number; height: number }, max: { width: number; height: number }) {
    const scale = Math.min(max.width / img.width, max.height / img.height);
    const [w, h] = [img.width * scale, img.height * scale];
    this.need(h + 8);
    this.images.push(img);
    this.put(`q ${n(w)} 0 0 ${n(h)} ${PAGE.side} ${n(PAGE.height - this.y - h - 4)} cm /I${this.images.length} Do Q`);
    this.y += h + 8;
  }

  bytes(): Buffer {
    const parts: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
    const at: number[] = [];
    let length = parts[0].length;
    const add = (chunk: Buffer) => {
      parts.push(chunk);
      length += chunk.length;
    };
    const object = (dict: string, stream?: Buffer) => {
      at.push(length);
      add(Buffer.from(`${at.length} 0 obj\n${dict}${stream ? "\nstream\n" : ""}`, "latin1"));
      if (stream) add(stream);
      add(Buffer.from(`${stream ? "\nendstream" : ""}\nendobj\n`, "latin1"));
    };
    const [firstImage, firstPage] = [6, 6 + this.images.length];
    this.pages.forEach((ops, i) => {
      const [left, right] = [this.footer, `Page ${i + 1} of ${this.pages.length}`];
      const grey = rgb([0.45, 0.45, 0.45], "rg");
      ops.push(`BT /R 8 Tf ${grey} ${PAGE.side} 32 Td ${hex(left, false)} Tj ET`, `BT /R 8 Tf ${grey} ${n(PAGE.width - PAGE.side - textWidth(right, 8))} 32 Td ${hex(right, false)} Tj ET`);
    });
    const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
    object("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>");
    object(`<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(" ")}] >>`);
    object(font("Helvetica"));
    object(font("Helvetica-Bold"));
    object(`<< /Producer (Tiny Humans) /Title <${Buffer.from(`\ufeff${this.title}`, "utf16le").swap16().toString("hex")}> >>`);
    for (const i of this.images) object(`<< /Type /XObject /Subtype /Image /Width ${i.width} /Height ${i.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${i.jpeg.length} >>`, i.jpeg);
    const images = this.images.map((_, i) => `/I${i + 1} ${firstImage + i} 0 R`).join(" ");
    this.pages.forEach((ops, i) => {
      const stream = deflateSync(Buffer.from(ops.join("\n"), "latin1"));
      object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Contents ${firstPage + i * 2 + 1} 0 R /Resources << /Font << /R 3 0 R /B 4 0 R >> /XObject << ${images} >> >> >>`);
      object(`<< /Length ${stream.length} /Filter /FlateDecode >>`, stream);
    });
    const start = length;
    add(Buffer.from(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${at.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${start}\n%%EOF\n`, "latin1"));
    return Buffer.concat(parts);
  }
}
