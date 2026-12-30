import "server-only";
import { after } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, isDatabaseConfigured, isMissingTable, isUniqueViolation } from "@/lib/db/client";
import { bookings, galleries, photoWaivers, waiverFiles } from "@/lib/db/schema";
import { driveProblem, saveWaiverFile } from "@/lib/gallery/drive";
import { clientFolderName, numberedName } from "@/lib/gallery/names";
import { log } from "@/lib/log";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";
import { reportFailure } from "@/lib/monitoring/report";
import { postingLine, waiverPdf } from "./pdf";
import { getSignedWaiver } from "./server";

/** "Baby Leo", or "Baby Leo 2" when another family has that name. */
const isNamed = (name: string, base: string) => name === base || (name.startsWith(`${base} `) && /^\d+$/.test(name.slice(base.length + 1)));

/** The name this family's PDF goes by: theirs already, else the first one nobody has. Kept before the file is saved, so two families never write over each other. */
async function nameFor(reference: string, base: string, current: string | null): Promise<string> {
  if (current && isNamed(current, base)) return current;
  for (let n = 1; n <= 30; n++) {
    const name = numberedName(base, n);
    try {
      await getDb().insert(waiverFiles).values({ bookingReference: reference, name }).onConflictDoUpdate({ target: waiverFiles.bookingReference, set: { name } });
      return name;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new Error("Too many waivers with this name");
}

/**
 * Every family's waiver is in the owner's OneDrive as a PDF (owner, Dec 29), named after the baby like their client
 * folder, with what he can post: one file per family, the release that counts today. Runs when one is signed or taken
 * back, when Leads opens and once a day, so the ones signed before and the ones OneDrive refused get there too, up to
 * `max` per run. Practice families and deleted leads are left out. Never throws; returns how many it saved.
 */
export async function syncWaiverFiles(max = 10): Promise<number> {
  if (!isDatabaseConfigured() || !isMicrosoftConfigured()) return 0;
  let [saved, failed] = [0, 0];
  try {
    const db = getDb();
    const rows = await db
      .select({ id: photoWaivers.id, reference: photoWaivers.bookingReference, status: photoWaivers.status, children: photoWaivers.children, familyName: photoWaivers.familyName, folder: galleries.folderName, file: waiverFiles })
      .from(photoWaivers)
      .innerJoin(bookings, and(eq(bookings.id, photoWaivers.bookingId), eq(bookings.isTest, false)))
      .leftJoin(galleries, eq(galleries.bookingId, photoWaivers.bookingId))
      .leftJoin(waiverFiles, eq(waiverFiles.bookingReference, photoWaivers.bookingReference))
      .where(inArray(photoWaivers.status, ["signed", "revoked"]))
      .orderBy(desc(photoWaivers.signedAt));
    // the active release, else the last one they took back
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!latest.has(r.reference) || (r.status === "signed" && latest.get(r.reference)!.status !== "signed")) latest.set(r.reference, r);
    for (const r of latest.values()) {
      const base = r.folder ?? clientFolderName({ babyNames: r.children.map((c) => c.name), parentName: r.familyName });
      if (r.file?.fileId && r.file.waiverId === r.id && r.file.status === r.status && isNamed(r.file.name, base)) continue;
      if (saved >= max) break;
      const w = await getSignedWaiver(r.id);
      if (!w) continue;
      const name = await nameFor(r.reference, base, r.file?.name ?? null);
      const pdf = await waiverPdf(w, name, r.folder);
      let fileId: string;
      try {
        fileId = await saveWaiverFile(r.file?.fileId ?? null, `${name} - ${postingLine(w).text}.pdf`, pdf);
      } catch (err) {
        await reportFailure("onedrive", `A signed waiver's PDF wasn't saved in Waivers: ${driveProblem(err)}`, { severity: "error", ref: r.reference });
        // one PDF can be locked (open on his computer); a second no means OneDrive isn't answering: the next run saves the rest
        if (++failed === 2) break;
        continue;
      }
      await db.update(waiverFiles).set({ fileId, waiverId: w.id, status: w.status, savedAt: new Date() }).where(eq(waiverFiles.bookingReference, r.reference));
      saved++;
    }
  } catch (err) {
    if (!isMissingTable(err)) log.error("waiver.files", "Waiver PDFs not saved in OneDrive", { error: err as Error });
  }
  return saved;
}

/** The same, once the response has gone out: OneDrive never slows a signature or a page. */
export function scheduleWaiverFiles(): void {
  const run = () => syncWaiverFiles();
  try {
    after(run);
  } catch {
    // outside a request (scripts): just run it
    void run();
  }
}
