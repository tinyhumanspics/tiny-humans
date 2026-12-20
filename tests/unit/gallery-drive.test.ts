import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

/* A tiny OneDrive in memory behind graphFetch: folders by parent, 409 when a name is taken. */
type Item = { id: string; name: string; parentId: string; folder?: object; file?: { mimeType: string } };
const items = new Map<string, Item>();
let n = 0;
let denied = false;
const calls: string[] = [];

vi.mock("@/lib/microsoft/graph", () => {
  class GraphError extends Error {
    constructor(readonly status: number, readonly code?: string, message = "graph") {
      super(message);
    }
  }
  const json = (i: Item) => ({ id: i.id, name: i.name, webUrl: `https://od/${i.id}`, parentReference: { id: i.parentId }, ...(i.folder ? { folder: {} } : { file: i.file }) });
  const kids = (p: string) => [...items.values()].filter((i) => i.parentId === p);
  return {
    GraphError,
    graphFetch: async (url: string, init: { method?: string; body?: string } = {}) => {
      calls.push(`${init.method ?? "GET"} ${url.split("?")[0]}`);
      if (denied) throw new GraphError(403, "accessDenied");
      const path = url.split("?")[0].replace(/^\/users\/[^/]+\/drive\//, "");
      const byName = path.match(/^(root|items\/([^/:]+)):\/(.+)$/);
      if (byName) {
        const parent = byName[1] === "root" ? "root" : decodeURIComponent(byName[2]);
        const hit = kids(parent).find((i) => i.name === decodeURIComponent(byName[3]));
        if (!hit) throw new GraphError(404, "itemNotFound");
        return json(hit);
      }
      const del = path.match(/^items\/([^/]+)$/);
      if (del && init.method === "DELETE") {
        // to the Recycle bin: it and what's in it are gone from the drive
        const id = decodeURIComponent(del[1]);
        if (!items.has(id)) throw new GraphError(404, "itemNotFound");
        const drop = (x: string) => {
          for (const k of kids(x)) drop(k.id);
          items.delete(x);
        };
        drop(id);
        return undefined;
      }
      const copy = path.match(/^items\/([^/]+)\/copy$/);
      if (copy) return undefined;
      const patch = path.match(/^items\/([^/]+)$/);
      if (patch && init.method === "PATCH") {
        const it = items.get(decodeURIComponent(patch[1]));
        if (!it) throw new GraphError(404, "itemNotFound");
        const name = JSON.parse(init.body!).name as string;
        if (kids(it.parentId).some((i) => i.name === name && i.id !== it.id)) throw new GraphError(409, "nameAlreadyExists");
        it.name = name;
        return json(it);
      }
      const m = path.match(/^(root|items\/([^/]+))(\/children)?$/)!;
      const id = m[1] === "root" ? "root" : decodeURIComponent(m[2]);
      if (id !== "root" && !items.has(id)) throw new GraphError(404, "itemNotFound");
      if (m[3] && init.method === "POST") {
        const b = JSON.parse(init.body!);
        if (kids(id).some((i) => i.name === b.name)) throw new GraphError(409, "nameAlreadyExists");
        const it: Item = { id: `F${++n}`, name: b.name, parentId: id, folder: {} };
        items.set(it.id, it);
        return json(it);
      }
      if (m[3]) return { value: kids(id).map(json) };
      const it = items.get(id);
      if (!it) throw new GraphError(404, "itemNotFound");
      return json(it);
    },
  };
});
vi.mock("@/lib/microsoft/auth", () => ({ GraphAuthError: class extends Error {} }));
vi.mock("@/lib/microsoft/config", () => ({ microsoftConfig: () => ({ mailbox: "hello@tinyhumans.photography" }) }));

const add = (name: string, parentId: string, file?: string) => {
  const it: Item = { id: `F${++n}`, name, parentId, ...(file ? { file: { mimeType: file } } : { folder: {} }) };
  items.set(it.id, it);
  return it.id;
};
const pathOf = (id: string): string => {
  const it = items.get(id)!;
  return it.parentId === "root" ? it.name : `${pathOf(it.parentId)}/${it.name}`;
};

beforeEach(() => {
  items.clear();
  calls.length = 0;
  denied = false;
  vi.resetModules();
});

describe("OneDrive client folders", () => {
  test("makes Tiny Humans/Clients the first time, then the family's folder with its two numbered folders (owner, Dec 19)", async () => {
    const { createClientFolders } = await import("@/lib/gallery/drive");
    const f = await createClientFolders("Baby Mateo");
    expect(pathOf(f.client.id)).toBe("Tiny Humans/Clients/Baby Mateo");
    expect(pathOf(f.peek.id)).toBe("Tiny Humans/Clients/Baby Mateo/1 Sneak peek");
    expect(pathOf(f.final.id)).toBe("Tiny Humans/Clients/Baby Mateo/3 Finished pictures");
    expect(f.numbered).toBe(true);
    expect(f.client.webUrl).toMatch(/^https:\/\/od\//);
    expect(calls.every((c) => c.includes("/users/hello%40tinyhumans.photography/drive/"))).toBe(true);
  });

  test("a taken name becomes Baby Mateo 2; an existing Clients folder is used as it is", async () => {
    const th = add("Tiny Humans", "root");
    const clients = add("Clients", th);
    add("Baby Mateo", clients);
    const { createClientFolders } = await import("@/lib/gallery/drive");
    const f = await createClientFolders("Baby Mateo");
    expect(f.client.name).toBe("Baby Mateo 2");
    expect([...items.values()].filter((i) => i.name === "Clients")).toHaveLength(1);
  });

  test("linking a hand-made folder adds only the missing folders inside", async () => {
    const th = add("Tiny Humans", "root");
    const clients = add("Clients", th);
    const david = add("Baby David", clients);
    const peek = add("Sneak peek", david);
    const { ensureSubfolders, listClientFolders } = await import("@/lib/gallery/drive");
    const { peek: p, final, numbered } = await ensureSubfolders(david);
    expect(p.id).toBe(peek);
    expect(pathOf(final.id)).toBe("Tiny Humans/Clients/Baby David/Finished pictures");
    expect(numbered).toBe(false);
    // a folder with neither gets the numbered ones (owner, Dec 19)
    const zoe = add("Baby Zoe", clients);
    const z = await ensureSubfolders(zoe);
    expect([pathOf(z.peek.id), pathOf(z.final.id), z.numbered]).toEqual(["Tiny Humans/Clients/Baby Zoe/1 Sneak peek", "Tiny Humans/Clients/Baby Zoe/3 Finished pictures", true]);
    add("Baby Ana", clients);
    add("notes.txt", clients, "text/plain");
    expect((await listClientFolders()).map((x) => x.name)).toEqual(["Baby Ana", "Baby David", "Baby Zoe"]);
  });

  test("the video folder (owner, Dec 12): made once, only when asked; lists the videos in it, never photos or notes", async () => {
    const { createClientFolders, ensureVideoFolder, listPhotos, listVideos } = await import("@/lib/gallery/drive");
    const f = await createClientFolders("Baby Luna");
    const inside = () => [...items.values()].filter((i) => i.parentId === f.client.id).map((i) => i.name);
    expect(inside()).toEqual(["1 Sneak peek", "3 Finished pictures"]);
    const video = await ensureVideoFolder(f.client.id, true);
    expect(pathOf(video.id)).toBe("Tiny Humans/Clients/Baby Luna/4 Video");
    expect((await ensureVideoFolder(f.client.id, true)).id).toBe(video.id);
    // a family whose folders were made before Dec 19
    expect((await ensureVideoFolder(add("Baby Kai", "root"), false)).name).toBe("Finalized video");
    add("Luna 2.MOV", video.id, "application/octet-stream");
    add("Luna 1.mp4", video.id, "video/mp4");
    add("cover.jpg", video.id, "image/jpeg");
    add("notes.txt", video.id, "text/plain");
    expect((await listVideos(video.id)).map((v) => v.name)).toEqual(["Luna 1.mp4", "Luna 2.MOV"]);
    // a video dropped with the photos isn't a photo
    add("IMG_1.jpg", f.final.id, "image/jpeg");
    add("clip.mp4", f.final.id, "video/mp4");
    expect((await listPhotos(f.final.id)).map((p) => p.name)).toEqual(["IMG_1.jpg"]);
  });

  test("RAW files are photos in the sneak peek, never in the finished photos (owner, Dec 13)", async () => {
    const { countImages, listPhotos } = await import("@/lib/gallery/drive");
    const peek = add("Sneak peek", "root");
    add("DSC2.ARW", peek, "application/octet-stream");
    add("DSC1.arw", peek, "image/x-sony-arw");
    const family = add("Family", peek);
    // the camera saved this one twice, as RAW and as JPG: it shows once
    add("DSC3.ARW", family, "application/octet-stream");
    add("DSC3.JPG", family, "image/jpeg");
    expect((await listPhotos(peek, true)).map((p) => p.name)).toEqual(["DSC1.arw", "DSC2.ARW", "DSC3.JPG"]);
    expect(await countImages(peek)).toBe(3);
    expect((await listPhotos(peek)).map((p) => p.name)).toEqual(["DSC3.JPG"]);
  });

  test("counts photos (and photos in section folders), not other files", async () => {
    const peek = add("Sneak peek", "root");
    for (let i = 0; i < 3; i++) add(`IMG_${i}.jpg`, peek, "image/jpeg");
    add("IMG_9.HEIC", peek, "application/octet-stream");
    add("notes.txt", peek, "text/plain");
    const fam = add("Family", peek);
    add("IMG_10.jpg", fam, "image/jpeg");
    const { countImages } = await import("@/lib/gallery/drive");
    expect(await countImages(peek)).toBe(5);
  });

  test("without the permission the owner reads what to fix", async () => {
    denied = true;
    const { createClientFolders, driveProblem } = await import("@/lib/gallery/drive");
    const err = await createClientFolders("Baby Mateo").catch((e: unknown) => e);
    expect(driveProblem(err)).toBe("The website isn't allowed into OneDrive (Entra: Files.ReadWrite.All + Grant admin consent).");
  });
});

describe("when the Clients folder disappears", () => {
  test("finds or makes it again instead of failing until the site restarts", async () => {
    const { createClientFolders } = await import("@/lib/gallery/drive");
    await createClientFolders("Baby Ana");
    items.clear(); // the owner deleted Tiny Humans (or OneDrive was reset)
    const f = await createClientFolders("Baby Leo");
    expect(pathOf(f.client.id)).toBe("Tiny Humans/Clients/Baby Leo");
  });
});

describe("sneak peek photos and Their picks", () => {
  test("photos A to Z with their section (subfolder); copies keep the section in the name", async () => {
    const peek = add("Sneak peek", "root");
    add("IMG_10.jpg", peek, "image/jpeg");
    add("IMG_2.jpg", peek, "image/jpeg");
    const fam = add("Family", peek);
    add("IMG_2.jpg", fam, "image/jpeg");
    const { copyName, listPhotos } = await import("@/lib/gallery/drive");
    const photos = await listPhotos(peek);
    expect(photos.map((p) => `${p.section ?? "-"}/${p.name}`)).toEqual(["-/IMG_2.jpg", "-/IMG_10.jpg", "Family/IMG_2.jpg"]);
    expect(photos.map(copyName)).toEqual(["IMG_2.jpg", "IMG_10.jpg", "Family - IMG_2.jpg"]);
  });

  test("copies go into Their picks inside OneDrive, by name, replacing (Copy again makes no duplicates)", async () => {
    const client = add("Baby Ana", "root");
    const photo = add("IMG_1.jpg", client, "image/jpeg");
    const { copyInto, picksFolderFor } = await import("@/lib/gallery/drive");
    const picks = await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: null }, false);
    expect(pathOf(picks.id)).toBe("Baby Ana/Their picks");
    expect((await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: null }, false)).id).toBe(picks.id);
    await copyInto(picks.id, [{ id: photo, name: "Family - IMG_1.jpg" }]);
    expect(calls.filter((c) => c.startsWith("POST") && c.includes(`/items/${photo}/copy`))).toHaveLength(1);
  });

  test("they chose again: a new folder each time, the older ones stay as they are (owner, Dec 14)", async () => {
    const client = add("Baby Ana", "root");
    const { picksFolderFor } = await import("@/lib/gallery/drive");
    const first = await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: null }, false);
    add("IMG_1.jpg", first.id, "image/jpeg");
    const second = await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: null }, true);
    expect(pathOf(second.id)).toBe("Baby Ana/Their picks updated");
    expect((await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: null }, true)).name).toBe("Their picks updated 2");
    // extras bought later go with the new picks, even when the owner renamed that folder
    items.get(second.id)!.name = "Editing these";
    expect((await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: second.id }, true)).id).toBe(second.id);
    expect([...items.values()].filter((i) => i.parentId === first.id)).toHaveLength(1);
    expect(calls.every((c) => !/^(DELETE|PATCH)/.test(c))).toBe(true);
    // the owner trashed it: a new one, never mixed into the older picks
    items.delete(second.id);
    expect((await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: second.id }, true)).name).toBe("Their picks updated");
  });

  test("numbered folders: Round 1 in 2 Their picks; changed picks keep the old ones as Round 1 (replaced); after delivery Round 2, 3 (owner, Dec 19)", async () => {
    const client = add("Baby Ana", "root");
    const { newPicksFolderFor, picksFolderFor } = await import("@/lib/gallery/drive");
    const place = { clientFolderId: client, numberedFolders: true };
    const first = await picksFolderFor({ ...place, picksFolderId: null }, false);
    expect(pathOf(first.id)).toBe("Baby Ana/2 Their picks/Round 1");
    add("IMG_1.jpg", first.id, "image/jpeg");
    // extras sent before delivery go with them
    expect((await picksFolderFor({ ...place, picksFolderId: first.id }, false)).id).toBe(first.id);
    // they changed their picks: the old folder stays, renamed, with its photos
    const again = await picksFolderFor({ ...place, picksFolderId: null }, true);
    expect(pathOf(again.id)).toBe("Baby Ana/2 Their picks/Round 1");
    expect(again.id).not.toBe(first.id);
    expect(pathOf(first.id)).toBe("Baby Ana/2 Their picks/Round 1 (replaced)");
    expect([...items.values()].filter((i) => i.parentId === first.id)).toHaveLength(1);
    // changed twice: the older one stays too
    const third = await picksFolderFor({ ...place, picksFolderId: null }, true);
    expect(pathOf(again.id)).toBe("Baby Ana/2 Their picks/Round 1 (replaced) 2");
    // after delivery: a folder per round, the same one while they're still sending that round
    const r2 = await newPicksFolderFor({ ...place, newPicksFolderId: null }, true, 2);
    expect(pathOf(r2.id)).toBe("Baby Ana/2 Their picks/Round 2");
    expect((await newPicksFolderFor({ ...place, newPicksFolderId: r2.id }, false, 2)).id).toBe(r2.id);
    const r3 = await newPicksFolderFor({ ...place, newPicksFolderId: r2.id }, true, 3);
    expect(pathOf(r3.id)).toBe("Baby Ana/2 Their picks/Round 3");
    expect(pathOf(third.id)).toBe("Baby Ana/2 Their picks/Round 1");
    expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  });

  test("picks after delivery go into New picks; the next reopen gets New picks 2; Their picks stays (owner, Dec 18)", async () => {
    const client = add("Baby Ana", "root");
    const { newPicksFolderFor, picksFolderFor } = await import("@/lib/gallery/drive");
    const theirs = await picksFolderFor({ clientFolderId: client, numberedFolders: false, picksFolderId: null }, false);
    add("IMG_1.jpg", theirs.id, "image/jpeg");
    const first = await newPicksFolderFor({ clientFolderId: client, numberedFolders: false, newPicksFolderId: null }, true, 2);
    expect(pathOf(first.id)).toBe("Baby Ana/New picks");
    // more from the same reopen: the same folder
    expect((await newPicksFolderFor({ clientFolderId: client, numberedFolders: false, newPicksFolderId: first.id }, false, 2)).id).toBe(first.id);
    // the next reopen (after "your extra photos are ready"): a new one
    const second = await newPicksFolderFor({ clientFolderId: client, numberedFolders: false, newPicksFolderId: first.id }, true, 3);
    expect(pathOf(second.id)).toBe("Baby Ana/New picks 2");
    // the owner trashed it: a new one, never Their picks
    items.delete(second.id);
    expect((await newPicksFolderFor({ clientFolderId: client, numberedFolders: false, newPicksFolderId: second.id }, false, 3)).id).not.toBe(second.id);
    expect([...items.values()].filter((i) => i.parentId === theirs.id)).toHaveLength(1);
    expect(calls.every((c) => !/^(DELETE|PATCH)/.test(c))).toBe(true);
  });

  test("Clean up (owner, Dec 19): the sneak peek and every picks folder go to the Recycle bin; Finished pictures, the video and the rest stay", async () => {
    const { listFolders, recycle } = await import("@/lib/gallery/drive");
    const { cleanableFolder } = await import("@/lib/gallery/names");
    const numbered = add("Baby Ana", "root");
    for (const name of ["1 Sneak peek", "2 Their picks", "3 Finished pictures", "4 Video", "Behind the scenes"]) add(name, numbered);
    const round = add("Round 1", [...items.values()].find((i) => i.name === "2 Their picks")!.id);
    add("DSC01.ARW", round, "image/x-sony-arw");
    const old = add("Baby Leo", "root");
    for (const name of ["Sneak peek", "Their picks", "Their picks updated", "New picks", "New picks 2", "Finished pictures", "Finalized video"]) add(name, old);
    for (const folder of [numbered, old]) for (const f of await listFolders(folder)) if (cleanableFolder(f.name)) await recycle(f.id);
    expect((await listFolders(numbered)).map((f) => f.name)).toEqual(["3 Finished pictures", "4 Video", "Behind the scenes"]);
    expect((await listFolders(old)).map((f) => f.name)).toEqual(["Finalized video", "Finished pictures"]);
    expect(items.has(round)).toBe(false);
    // gone already (deleted by hand): nothing to do
    await expect(recycle(round)).resolves.toBeUndefined();
    expect(["Sneak peek 2", "their picks", "2 Their picks"].every(cleanableFolder)).toBe(true);
    expect(["3 Finished pictures", "Finished pictures", "Finalized video", "4 Video", "Baby Ana", "Picks for print"].some(cleanableFolder)).toBe(false);
  });
});
