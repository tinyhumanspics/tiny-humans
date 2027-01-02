import { inflateSync } from "node:zlib";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { V3_SNAPSHOT } from "../e2e/fixtures/waiver-v3";
import { photoWaivers, waiverFiles } from "@/lib/db/schema";
import { textWidth, wrap } from "@/lib/pdf";
import { waiverFacts } from "@/lib/waiver/facts";
import { WAIVER_USES, waiverSnapshot, waiverVersionFor, type WaiverUses } from "@/lib/waiver/text";

/**
 * Every signed waiver is a PDF in the owner's OneDrive (owner, Dec 29), named after the baby and what the family said
 * yes to. The real code runs against a fake Postgres and a fake OneDrive (`Tiny Humans/Waivers`: file id → name, pages).
 */
type Uses = Partial<WaiverUses>;
interface Row { id: string; ref: string; baby: string | null; folder: string | null; status: string; uses: Uses }
interface File { bookingReference: string; name: string; fileId: string | null; waiverId: string | null; status: string | null }
const h = vi.hoisted(() => ({ rows: [] as Row[], files: new Map<string, File>(), drive: new Map<string, { name: string; pdf: Buffer }>(), calls: [] as string[], made: 0, down: false, locked: "", png: "", reported: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/monitoring/report", () => ({ reportFailure: vi.fn(async (_area: string, message: string) => void h.reported.push(message)) }));
vi.mock("@/lib/microsoft/graph", () => {
  class GraphError extends Error {
    constructor(readonly status: number, readonly code: string | undefined, message: string) {
      super(message);
    }
  }
  return {
    GraphError,
    graphFetch: vi.fn(async (path: string, init: { method?: string; body?: string | Uint8Array } = {}) => {
      const method = init.method ?? "GET";
      if (method === "GET") return { id: `FOLDER-${decodeURIComponent(path.match(/:\/([^?]+)/)![1])}`, name: "x", folder: {} };
      h.calls.push(`${method} ${decodeURIComponent(path.split("/drive/")[1])}`);
      if (h.down) throw new GraphError(503, "ServiceUnavailable", "down");
      if (h.locked && path.includes(h.locked)) throw new GraphError(423, "resourceLocked", "open somewhere");
      const isNew = path.match(/:\/(.+):\/content$/);
      const id = isNew ? `FILE-${++h.made}` : path.match(/items\/([^/]+)/)![1];
      if (!isNew && !h.drive.has(id)) throw new GraphError(404, "itemNotFound", "gone");
      const file = h.drive.get(id) ?? { name: decodeURIComponent(isNew![1]), pdf: Buffer.alloc(0) };
      if (method === "PATCH") file.name = JSON.parse(init.body as string).name;
      else file.pdf = Buffer.from(init.body as Uint8Array);
      h.drive.set(id, file);
      return { id, name: file.name };
    }),
  };
});
vi.mock("@/lib/db/client", async (original) => {
  const cols = (t: Parameters<typeof getTableColumns>[0], v: object) => Object.keys(getTableColumns(t)).map((k) => (v as Record<string, unknown>)[k] ?? null);
  const waiver = (r: Row) => ({
    id: r.id, bookingId: r.ref, bookingReference: r.ref, familyName: "Ana López", children: [{ name: r.baby, age: "" }], sessionDate: "2026-12-27", version: waiverVersionFor("baby"), language: "en",
    textSnapshot: waiverSnapshot("en", waiverFacts({ parentName: "Ana López", children: [{ name: r.baby, age: "" }], sessionDate: "2026-12-27" }, "en")), textSha256: "ab".repeat(32), uses: r.uses, firstNameOk: true,
    signerName: "Ana María López", relationship: "parent", signaturePng: h.png, signedAt: "2026-12-27 17:12:00+00", status: r.status, revokedAt: r.status === "revoked" ? "2026-12-29 17:12:00+00" : null, createdAt: "2026-12-27 17:12:00+00",
  });
  const db = drizzle(async (sql, params) => {
    if (/^insert into "waiver_files"/.test(sql)) {
      const [ref, name] = params as string[];
      if ([...h.files.values()].some((f) => f.name === name && f.bookingReference !== ref)) throw Object.assign(new Error("duplicate key"), { code: "23505" });
      h.files.set(ref, { fileId: null, waiverId: null, status: null, ...h.files.get(ref), bookingReference: ref, name });
      return { rows: [] };
    }
    if (/^update "waiver_files"/.test(sql)) {
      const [fileId, waiverId, status, , ref] = params as string[];
      Object.assign(h.files.get(ref)!, { fileId, waiverId, status });
      return { rows: [] };
    }
    if (/left join "waiver_files"/.test(sql)) return { rows: h.rows.map((r) => [r.id, r.ref, r.status, [{ name: r.baby, age: "" }], "Ana López", r.folder, ...cols(waiverFiles, h.files.get(r.ref) ?? {})]) };
    if (/from "photo_waivers"/.test(sql)) return { rows: h.rows.filter((r) => params.includes(r.id)).map((r) => cols(photoWaivers, waiver(r))) };
    return { rows: [] };
  });
  return { ...(await original<object>()), getDb: () => db, isDatabaseConfigured: () => true };
});

import { syncWaiverFiles } from "@/lib/waiver/files";
import { postingLine, waiverPdf } from "@/lib/waiver/pdf";

const row = (over: Partial<Row> = {}): Row => ({ id: "11111111-0000-4000-8000-000000000001", ref: "TH-1", baby: "Leo", folder: "Baby Leo", status: "signed", uses: { website: true, social: true }, ...over });
const names = () => [...h.drive.values()].map((f) => f.name);
/** What a PDF says, page by page: its text is written as hex inside each page's packed stream. */
function pagesOf(pdf: Buffer): string[] {
  const raw = pdf.toString("latin1");
  return [...raw.matchAll(/\/Filter \/FlateDecode >>\nstream\n/g)].map((m) => {
    const from = m.index + m[0].length;
    const ops = inflateSync(pdf.subarray(from, raw.indexOf("\nendstream", from))).toString("latin1");
    return [...ops.matchAll(/<([0-9a-f]*)> Tj/g)].map((t) => Buffer.from(t[1], "hex").toString("latin1")).join(" ");
  });
}

beforeAll(async () => {
  h.png = (await sharp({ create: { width: 300, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()).toString("base64");
});
beforeEach(() => {
  Object.assign(h, { rows: [], files: new Map(), drive: new Map(), calls: [], made: 0, down: false, locked: "", reported: [] });
  for (const k of ["TENANT_ID", "CLIENT_ID", "CLIENT_SECRET"]) vi.stubEnv(`MICROSOFT_${k}`, "x");
});
afterEach(() => vi.unstubAllEnvs());

test("what he can post, in the file's name: faces, no faces, one place, both, or private", () => {
  const line = (uses: Uses, status = "signed") => postingLine({ status, uses });
  expect(line({ website: true, social: true })).toEqual({ tone: "yes", text: "YES - website and Instagram" });
  expect(line({ website: true }).text).toBe("YES - website only");
  expect(line({ social: true }).text).toBe("YES - Instagram only");
  expect(line({ websiteFaceless: true, socialFaceless: true })).toEqual({ tone: "faceless", text: "YES but NO FACE - website and Instagram" });
  expect(line({ websiteFaceless: true }).text).toBe("YES but NO FACE - website only");
  expect(line({ website: true, socialFaceless: true })).toEqual({ tone: "faceless", text: "YES - website, and Instagram with NO FACE" });
  expect(line({ websiteFaceless: true, social: true })).toEqual({ tone: "faceless", text: "YES - Instagram, and website with NO FACE" });
  // one portfolio question for both places (v4)
  expect([line({ portfolio: true }).text, line({ faceless: true }).text]).toEqual(["YES - website and Instagram", "YES but NO FACE - website and Instagram"]);
  // behind the scenes alone is not a yes to their photos
  expect(line({ btsPhotos: true, bts: true })).toEqual({ tone: "private", text: "PRIVATE" });
  expect(line({ website: true, social: true }, "revoked")).toEqual({ tone: "private", text: "PRIVATE - they changed their mind" });
  expect(line({ btsFaceless: true }).text).toBe("PRIVATE");
  // OneDrive refuses these in a name
  for (const uses of WAIVER_USES) expect(line({ [uses]: true }).text).not.toMatch(/["*:<>?/\\|#%]/);
});

describe("in OneDrive", () => {
  test("a signed waiver: one PDF in Tiny Humans/Waivers with the baby's name; nothing to do the next time", async () => {
    h.rows = [row()];
    expect(await syncWaiverFiles()).toBe(1);
    expect(h.calls).toEqual(["PUT items/FOLDER-Waivers:/Baby Leo - YES - website and Instagram.pdf:/content"]);
    const pages = pagesOf(h.drive.get("FILE-1")!.pdf);
    const page1 = pages[0];
    expect(page1).toMatch(/^Tiny Humans · Signed waiver Baby Leo YES - website and Instagram Website Yes, faces are OK Instagram and Facebook Yes, faces are OK/);
    expect(page1).toContain("OneDrive > Tiny Humans > Clients > Baby Leo");
    // who signed, with the signature, all on the last page
    expect(pages.at(-1)).toMatch(/About you Your full name: Ana María López .*Signed in English/);
    expect(await syncWaiverFiles()).toBe(0);
    expect(h.calls).toHaveLength(1);
  });

  test("behind-the-scenes videos without faces: on the first page and in the release", async () => {
    h.rows = [row({ uses: { website: true, btsFaceless: true } })];
    await syncWaiverFiles();
    const pages = pagesOf(h.drive.get("FILE-1")!.pdf);
    expect(pages[0]).toContain("Behind-the-scenes videos Yes, NO FACE");
    expect(pages.join(" ")).toContain("Yes, but no faces");
  });

  test("they change their mind, then sign again: the same file, renamed before its pages change", async () => {
    h.rows = [row()];
    await syncWaiverFiles();
    h.rows = [row({ status: "revoked" })];
    h.calls = [];
    expect(await syncWaiverFiles()).toBe(1);
    expect(h.calls).toEqual(["PATCH items/FILE-1", "PUT items/FILE-1/content"]);
    expect(names()).toEqual(["Baby Leo - PRIVATE - they changed their mind.pdf"]);
    const [page1] = pagesOf(h.drive.get("FILE-1")!.pdf);
    expect(page1).toContain("Permission taken back on Dec 29, 2026");
    expect(page1).not.toContain("faces are OK");
    // the new signature counts, not the one they took back
    h.rows = [row({ status: "revoked" }), row({ id: "11111111-0000-4000-8000-000000000002", uses: { websiteFaceless: true } })];
    await syncWaiverFiles();
    expect(names()).toEqual(["Baby Leo - YES but NO FACE - website only.pdf"]);
  });

  test("two babies with the same name never share a file; no name yet is the parent's, until their folder gets one", async () => {
    h.rows = [row({ folder: null }), row({ id: "11111111-0000-4000-8000-000000000002", ref: "TH-2", folder: null, uses: {} }), row({ id: "11111111-0000-4000-8000-000000000003", ref: "TH-3", baby: null, folder: null })];
    expect(await syncWaiverFiles()).toBe(3);
    expect(names()).toEqual(["Baby Leo - YES - website and Instagram.pdf", "Baby Leo 2 - PRIVATE.pdf", "Ana López - YES - website and Instagram.pdf"]);
    h.rows[2].folder = "Baby Mia";
    expect(await syncWaiverFiles()).toBe(1);
    expect(names()[2]).toBe("Baby Mia - YES - website and Instagram.pdf");
  });

  test("OneDrive is down: it's reported and stays to do; a PDF he deleted comes back when something changes", async () => {
    h.rows = [row(), row({ id: "11111111-0000-4000-8000-000000000002", ref: "TH-2", folder: "Baby Mia" })];
    h.down = true;
    // a third family isn't even tried
    h.rows.push(row({ id: "11111111-0000-4000-8000-000000000003", ref: "TH-3", folder: "Baby Zoe" }));
    expect(await syncWaiverFiles()).toBe(0);
    expect(h.calls).toHaveLength(2);
    expect(h.reported[0]).toBe("A signed waiver's PDF wasn't saved in Waivers: OneDrive said no (503 ServiceUnavailable).");
    h.rows.pop();
    h.down = false;
    expect(await syncWaiverFiles(1)).toBe(1);
    expect(await syncWaiverFiles()).toBe(1);
    h.drive.delete("FILE-1");
    expect(await syncWaiverFiles()).toBe(0);
    h.rows[0].status = "revoked";
    expect(await syncWaiverFiles()).toBe(1);
    expect(names()).toContain("Baby Leo - PRIVATE - they changed their mind.pdf");
  });

  test("one PDF is open on his computer: the others are still saved, that one the next time", async () => {
    h.rows = [row(), row({ id: "11111111-0000-4000-8000-000000000002", ref: "TH-2", folder: "Baby Mia" })];
    await syncWaiverFiles();
    h.rows.forEach((r) => (r.status = "revoked"));
    h.locked = "FILE-1";
    expect(await syncWaiverFiles()).toBe(1);
    expect(names()).toEqual(["Baby Leo - YES - website and Instagram.pdf", "Baby Mia - PRIVATE - they changed their mind.pdf"]);
    h.locked = "";
    expect(await syncWaiverFiles()).toBe(1);
    expect(names()[0]).toBe("Baby Leo - PRIVATE - they changed their mind.pdf");
  });

  test("no Microsoft settings (local copies, tests): nothing happens", async () => {
    vi.stubEnv("MICROSOFT_CLIENT_SECRET", "");
    h.rows = [row()];
    expect(await syncWaiverFiles()).toBe(0);
  });
});

test("an older release keeps its own words and order, and doesn't claim an answer about faces", async () => {
  const uses = { ...(Object.fromEntries(WAIVER_USES.map((k) => [k, false])) as WaiverUses), website: true };
  const pdf = await waiverPdf(
    { id: "a".repeat(36), status: "signed", signedAt: "2026-12-13T17:12:00.000Z", signerName: "Ana López", relationship: "guardian", uses, firstNameOk: false, language: "en", revokedAt: null, kind: "baby", version: "Photo and video release v3 (draft, Nov 2026)", reference: "TH-1", familyName: "Ana López", children: [], sessionDate: null, snapshot: V3_SNAPSHOT, sha256: "ab".repeat(32), signature: `data:image/png;base64,${h.png}`, revokeNote: null, bookingExists: true },
    "Baby Isla",
    null,
  );
  const all = pagesOf(pdf).join(" ");
  expect(all).toContain("Website Yes (this older waiver didn't ask about faces) Instagram and Facebook No");
  expect(all).toContain("Our website and online portfolio (tinyhumans.photography)");
  expect(all.indexOf("Where we may share them")).toBeLessThan(all.indexOf("What we promise"));
  expect(all).not.toContain("Their photos");
});

test("the PDF's text: lines fit, accents keep their width, a letter the font doesn't have never breaks it", () => {
  expect(textWidth("é", 10)).toBe(textWidth("e", 10));
  expect(wrap("uno dos tres", textWidth("uno dos", 10), 10)).toEqual(["uno dos", "tres"]);
  expect(wrap("a".repeat(50), 60, 10).join("")).toBe("a".repeat(50));
  expect(wrap("ş 👶 ñ", 200, 10)).toEqual(["ş 👶 ñ"]);
  expect(textWidth("👶", 10)).toBeGreaterThan(0);
  for (const line of wrap("Thank you for having us in your home! ".repeat(6), 120, 10)) expect(textWidth(line, 10)).toBeLessThanOrEqual(120);
});
