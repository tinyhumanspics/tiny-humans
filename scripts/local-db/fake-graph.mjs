// Fake Microsoft Graph for local development (calendar + a small OneDrive). Never used on Vercel.
// .env.local: MICROSOFT_TENANT_ID=local MICROSOFT_CLIENT_ID=local MICROSOFT_CLIENT_SECRET=local
//             MICROSOFT_GRAPH_BASE_URL=http://localhost:4545/v1.0 MICROSOFT_LOGIN_BASE_URL=http://localhost:4545
// Events live in memory. GET /_events lists them; touch scripts/local-db/.graph-down to simulate an outage, or
// .graph-slow for a Microsoft that takes 30 s to answer (Dec 12, 2026).
// OneDrive (brief 09): folders and files in memory. GET /_drive lists every path; POST /_drive/files
// {"folder": "Tiny Humans/Clients/Baby David", "count": 36} adds sample photos (making the folders); touch
// scripts/local-db/.drive-denied to answer like OneDrive without the Files.ReadWrite.All permission (403).
// {"folder": ".../Finalized video", "video": "/path/on/this/mac/movie.mp4"} adds that video (it plays and skips ahead).
// Photo thumbnails are the site's own sample pictures (public/portfolio/*.jpg), picked by item id.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.FAKE_GRAPH_PORT ?? 4545);
const events = new Map();
// Graph local time (Windows "Eastern Standard Time") -> UTC ISO, good enough for tests around now (handles EDT/EST).
const toUtc = (dt, tz) => {
  if (/UTC/i.test(tz)) return new Date(dt + "Z");
  const guess = new Date(dt + "Z");
  const ny = new Date(guess.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() + (utc - ny));
};
const send = (res, status, data) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(data === undefined ? "" : JSON.stringify(data));
};

// --- OneDrive: id -> { id, name, parentId, folder, mimeType } ---
const items = new Map([["root", { id: "root", name: "root", parentId: null, folder: true }]]);
const kids = (parentId) => [...items.values()].filter((i) => i.parentId === parentId);
const childNamed = (parentId, name) => kids(parentId).find((i) => i.name.toLowerCase() === name.toLowerCase());
const pathOf = (i) => (i.parentId === null ? "" : `${pathOf(items.get(i.parentId))}/${i.name}`.replace(/^\//, ""));
const asJson = (i) => ({
  id: i.id,
  name: i.name,
  webUrl: `https://onedrive.local/${encodeURI(pathOf(i))}`,
  parentReference: { id: i.parentId },
  ...(i.folder ? { folder: { childCount: kids(i.id).length } } : { file: { mimeType: i.mimeType }, size: i.local ? fs.statSync(i.local).size : 2_000_000 }),
});
const addItem = (parentId, name, folder, mimeType) => {
  const i = { id: randomUUID().replace(/-/g, "").toUpperCase(), name, parentId, folder, mimeType };
  items.set(i.id, i);
  return i;
};
const ensurePath = (path) => path.split("/").filter(Boolean).reduce((parent, name) => (childNamed(parent.id, name) ?? addItem(parent.id, name, true)), items.get("root"));
const notFound = (res) => send(res, 404, { error: { code: "itemNotFound", message: "not found" } });

const samples = fs.readdirSync(path.join(here, "../../public/portfolio")).filter((f) => f.endsWith(".jpg")).sort();
const sampleFor = (id) => path.join(here, "../../public/portfolio", samples[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % samples.length]);

function drive(req, res, rest, body, raw) {
  if (fs.existsSync(path.join(here, ".drive-denied"))) return send(res, 403, { error: { code: "accessDenied", message: "denied" } });
  // <item>:/<name>  (root:/A/B or items/ID:/Name)
  const byPath = rest.match(/^(root|items\/([^/:]+)):\/(.+)$/);
  if (byPath && req.method === "GET") {
    let cur = byPath[1] === "root" ? items.get("root") : items.get(decodeURIComponent(byPath[2]));
    for (const seg of byPath[3].split("/").map(decodeURIComponent)) cur = cur && childNamed(cur.id, seg);
    return cur ? send(res, 200, asJson(cur)) : notFound(res);
  }
  const thumbs = rest.match(/^items\/([^/]+)\/thumbnails$/);
  if (thumbs) {
    const it = items.get(decodeURIComponent(thumbs[1]));
    if (!it || it.folder) return notFound(res);
    const size = new URL(req.url, "http://x").searchParams.get("select") ?? "large";
    return send(res, 200, { value: [{ id: "0", [size]: { url: `http://localhost:${PORT}/_thumb/${it.id}?s=${size}` } }] });
  }
  const copy = rest.match(/^items\/([^/]+)\/copy$/);
  if (copy && req.method === "POST") {
    const it = items.get(decodeURIComponent(copy[1]));
    const b = JSON.parse(body || "{}");
    const to = items.get(b.parentReference?.id);
    if (!it || !to) return notFound(res);
    const name = b.name ?? it.name;
    const old = childNamed(to.id, name);
    if (old) items.delete(old.id);
    addItem(to.id, name, false, it.mimeType);
    res.writeHead(202, { location: `http://localhost:${PORT}/_monitor` });
    return res.end();
  }
  // a small upload (waiver PDFs): items/<folder>:/<name>:/content, or over a file: items/<id>/content
  const upload = req.method === "PUT" && rest.match(/^items\/([^/:]+)(?::\/([^/]+):)?\/content$/);
  if (upload) {
    const at = items.get(decodeURIComponent(upload[1]));
    if (!at) return notFound(res);
    const name = upload[2] && decodeURIComponent(upload[2]);
    const file = name ? (childNamed(at.id, name) ?? addItem(at.id, name, false, req.headers["content-type"])) : at;
    file.bytes = raw;
    return send(res, 201, asJson(file));
  }
  const m = rest.match(/^(root|items\/([^/]+))(\/children)?$/);
  if (!m) return notFound(res);
  const item = m[1] === "root" ? items.get("root") : items.get(decodeURIComponent(m[2]));
  if (!item) return notFound(res);
  if (m[3] && req.method === "POST") {
    const b = JSON.parse(body || "{}");
    if (childNamed(item.id, b.name)) return send(res, 409, { error: { code: "nameAlreadyExists", message: "exists" } });
    return send(res, 201, asJson(addItem(item.id, b.name, Boolean(b.folder), "image/jpeg")));
  }
  if (m[3]) return send(res, 200, { value: kids(item.id).map(asJson) });
  if (req.method === "PATCH") {
    const b = JSON.parse(body || "{}");
    const other = b.name && childNamed(item.parentId, b.name);
    if (other && other.id !== item.id) return send(res, 409, { error: { code: "nameAlreadyExists", message: "exists" } });
    if (b.name) item.name = b.name;
    return send(res, 200, asJson(item));
  }
  // a file's pre-authenticated download address, like OneDrive's (served below with CORS, as Graph documents)
  if (!item.folder && (new URL(req.url, "http://x").searchParams.get("select") ?? "").includes("downloadUrl")) {
    return send(res, 200, { ...asJson(item), "@microsoft.graph.downloadUrl": `http://localhost:${PORT}/_file/${item.id}` });
  }
  return send(res, 200, asJson(item));
}

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const body = raw.toString();
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (fs.existsSync(path.join(here, ".graph-down"))) return send(res, 503, { error: { code: "ServiceUnavailable", message: "simulated outage" } });
    if (fs.existsSync(path.join(here, ".graph-slow"))) await new Promise((r) => setTimeout(r, 30_000));
    if (url.pathname.endsWith("/oauth2/v2.0/token")) return send(res, 200, { access_token: "local-token", expires_in: 3600 });
    if (url.pathname === "/_events") return send(res, 200, [...events.values()]);
    if (url.pathname.startsWith("/_file/")) {
      const it = items.get(url.pathname.slice(7));
      if (it?.bytes) {
        res.writeHead(200, { "content-type": it.mimeType });
        return res.end(it.bytes);
      }
      if (it?.local) {
        // a video, in pieces (Range), like OneDrive's download address
        const size = fs.statSync(it.local).size;
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
        const from = range ? Number(range[1]) : 0;
        const to = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        res.writeHead(range ? 206 : 200, { "content-type": it.mimeType, "accept-ranges": "bytes", "content-length": to - from + 1, ...(range ? { "content-range": `bytes ${from}-${to}/${size}` } : {}), "access-control-allow-origin": "*", "content-disposition": `attachment; filename="${it.name}"` });
        return fs.createReadStream(it.local, { start: from, end: to }).pipe(res);
      }
      res.writeHead(200, { "content-type": "image/jpeg", "access-control-allow-origin": "*", "content-disposition": `attachment; filename="${it?.name ?? "photo.jpg"}"` });
      return res.end(fs.readFileSync(sampleFor(url.pathname.slice(7))));
    }
    if (url.pathname.startsWith("/_thumb/")) {
      res.writeHead(200, { "content-type": "image/jpeg" });
      // a video's still: the picture next to it with the same name (movie.mp4 → movie.jpg), when there is one
      const still = items.get(url.pathname.slice(8))?.local?.replace(/\.\w+$/, ".jpg");
      return res.end(fs.readFileSync(still && fs.existsSync(still) ? still : sampleFor(url.pathname.slice(8))));
    }
    if (url.pathname === "/_drive" && req.method === "GET") return send(res, 200, [...items.values()].filter((i) => i.id !== "root").map((i) => (url.searchParams.has("ids") ? { path: pathOf(i), id: i.id } : `${pathOf(i)}${i.folder ? "/" : ""}`)).sort());
    if (url.pathname === "/_drive/files" && req.method === "POST") {
      const b = JSON.parse(body || "{}");
      const folder = ensurePath(String(b.folder ?? ""));
      if (b.video) addItem(folder.id, path.basename(b.video), false, /\.mov$/i.test(b.video) ? "video/quicktime" : "video/mp4").local = b.video;
      if (b.raw) addItem(folder.id, path.basename(b.raw), false, "application/octet-stream").local = b.raw; // a camera RAW file on this computer
      const n = Math.min(500, Number(b.count) || 0);
      for (let k = 1; k <= n; k++) addItem(folder.id, `IMG_${String(4000 + k).padStart(4, "0")}.jpg`, false, "image/jpeg");
      return send(res, 201, asJson(folder));
    }
    const d = url.pathname.match(/^\/v1\.0\/users\/[^/]+\/drive\/(.+)$/);
    if (d) return drive(req, res, d[1], body, raw);
    const m = url.pathname.match(/^\/v1\.0\/users\/[^/]+\/(calendarView|events)(?:\/([^/]+))?$/);
    if (!m) return send(res, 404, { error: { code: "NotFound", message: url.pathname } });
    const [, kind, id] = m;
    if (kind === "calendarView") {
      const from = new Date(url.searchParams.get("startDateTime"));
      const to = new Date(url.searchParams.get("endDateTime"));
      const value = [...events.values()]
        .filter((e) => e.startUtc < to && e.endUtc > from)
        .map((e) => ({ id: e.id, showAs: e.showAs ?? "busy", isCancelled: false, start: { dateTime: e.startUtc.toISOString().slice(0, 19), timeZone: "UTC" }, end: { dateTime: e.endUtc.toISOString().slice(0, 19), timeZone: "UTC" } }));
      return send(res, 200, { value });
    }
    if (req.method === "POST" && !id) {
      const b = JSON.parse(body || "{}");
      const existing = [...events.values()].find((e) => e.transactionId && e.transactionId === b.transactionId);
      if (existing) return send(res, 201, { id: existing.id });
      const e = { id: randomUUID(), subject: b.subject, showAs: b.showAs, isAllDay: b.isAllDay, alertMinutes: b.reminderMinutesBeforeStart, categories: b.categories, location: b.location?.displayName, transactionId: b.transactionId, startUtc: toUtc(b.start.dateTime, b.start.timeZone), endUtc: toUtc(b.end.dateTime, b.end.timeZone), body: b.body?.content };
      events.set(e.id, e);
      return send(res, 201, { id: e.id });
    }
    if (req.method === "PATCH" && id && events.has(id)) {
      const b = JSON.parse(body || "{}");
      const e = events.get(decodeURIComponent(id));
      if (b.start) e.startUtc = toUtc(b.start.dateTime, b.start.timeZone);
      if (b.end) e.endUtc = toUtc(b.end.dateTime, b.end.timeZone);
      if (b.body) e.body = b.body.content;
      if (b.location) e.location = b.location.displayName;
      if (b.subject) e.subject = b.subject;
      return send(res, 200, { id: e.id });
    }
    if (req.method === "DELETE" && id) {
      events.delete(decodeURIComponent(id));
      return send(res, 204);
    }
    return send(res, 404, { error: { code: "ErrorItemNotFound", message: "not found" } });
  })
  .listen(PORT, () => console.log(`fake Graph on http://localhost:${PORT}`));
