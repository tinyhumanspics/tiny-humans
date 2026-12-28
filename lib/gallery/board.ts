import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import { bookingRules } from "@/config/booking";
import { todayInZone } from "@/lib/booking/timezone";
import { getDb, isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { adminPeople, bookingEditors, bookingEmails, bookings, galleries, galleryPicks } from "@/lib/db/schema";
import { isMicrosoftConfigured } from "@/lib/microsoft/config";
import { boardPlace } from "./board-rules";
import { LANES, type GalleryBoard, type GalleryBoardItem } from "./board-types";
import { isClosed } from "./closing";
import { countImages } from "./drive";
import { asParent, limitFor, numbersFor, paidUp } from "./family";
import { finishedFor, pendingExtras } from "./limit";
import { firstNameOf, isSplit, parentsLine, type Who } from "./parents";
import { roundOfPick } from "./rounds";

/** Closed galleries on the page: the newest few (the rest are done). */
const CLOSED_SHOWN = 10;

/**
 * /admin → Families → Galleries (owner, Dec 19): every family's gallery in its lane (boardPlace), the lanes in order,
 * the most pressing first in each. `editorId`: someone the owner added sees only the families they edit, To edit and
 * Ready to deliver.
 */
export async function galleryBoard(editorId: string | null): Promise<GalleryBoard> {
  if (!isDatabaseConfigured()) return { ready: false, items: [] };
  const db = getDb();
  const tz = bookingRules.timeZone;
  const now = new Date();
  const today = todayInZone(tz, now);
  const day = (d: Date | null) => (d ? todayInZone(tz, d) : null);
  let rows;
  try {
    rows = await db.select({ g: galleries, b: bookings }).from(galleries).innerJoin(bookings, eq(bookings.id, galleries.bookingId)).where(ne(bookings.status, "cancelled"));
  } catch (err) {
    if (isMissingTable(err)) return { ready: false, items: [] };
    throw err;
  }
  if (!rows.length) return { ready: true, items: [] };
  const bookingIds = rows.map((r) => r.b.id);
  const [picks, editors, peekEmails] = await Promise.all([
    db.select({ galleryId: galleryPicks.galleryId, sentAt: galleryPicks.sentAt, bw: galleryPicks.bw, roundNo: galleryPicks.roundNo, who: galleryPicks.who }).from(galleryPicks).where(inArray(galleryPicks.galleryId, rows.map((r) => r.g.id))),
    db
      .select({ bookingId: bookingEditors.bookingId, personId: adminPeople.id, name: adminPeople.name })
      .from(bookingEditors)
      .innerJoin(adminPeople, eq(adminPeople.id, bookingEditors.personId))
      .where(inArray(bookingEditors.bookingId, bookingIds))
      .catch((err) => (isMissingTable(err) ? [] : Promise.reject(err))),
    db
      .select({ bookingId: bookingEmails.bookingId })
      .from(bookingEmails)
      .where(and(inArray(bookingEmails.bookingId, bookingIds), eq(bookingEmails.kind, "after_session"), eq(bookingEmails.status, "sent"))),
  ]);
  const editorOf = new Map(editors.map((e) => [e.bookingId, e]));
  const peekSent = new Set(peekEmails.map((e) => e.bookingId));
  const drive = isMicrosoftConfigured();

  const items = await Promise.all(
    rows
      .filter(({ b }) => !editorId || editorOf.get(b.id)?.personId === editorId)
      .map(async ({ g, b }): Promise<GalleryBoardItem | null> => {
        // a shoot that hasn't happened yet isn't on the page (and needs no OneDrive or limit lookups)
        if (g.stage === "new" && !g.finalOnly && b.sessionEnd >= now) return null;
        const closed = isClosed(g, now);
        const delivered = !closed && g.stage === "final";
        const mine = picks.filter((p) => p.galleryId === g.id);
        const sent = mine.filter((p) => p.sentAt).length;
        // the limit (and the full gallery bought on /extras) only matters before delivery
        const limit = !closed && !delivered ? await limitFor(b, g) : null;
        const editing = !closed && !delivered && (g.stage === "editing" || g.finalOnly || Boolean(limit?.full));
        const [finalCount, paid] = await Promise.all([
          editing && drive && g.finalFolderId ? countImages(g.finalFolderId).catch(() => null) : null,
          delivered ? paidUp(b).catch(() => null) : null,
        ]);
        // split (owner, Dec 27): where each parent is, while they choose
        const numbers = g.stage === "peek" && !limit?.full && isSplit(g) ? await numbersFor(b, g) : null;
        const parent = (w: Who) => {
          const own = mine.filter((p) => p.who === w);
          return { name: firstNameOf(asParent(b, g, w).parentName), number: numbers?.[w].total ?? 0, chosen: own.length, sent: own.filter((p) => p.sentAt).length };
        };
        const place = boardPlace(
          {
            stage: g.stage,
            closed,
            finalOnly: g.finalOnly,
            full: Boolean(limit?.full),
            pixieset: peekSent.has(b.id) && !g.sneakPeekSentAt && !g.finalOnly,
            hasFolder: Boolean(g.clientFolderId),
            cleanedUp: Boolean(g.cleanedUpAt),
            sessionDate: b.sessionDate,
            sessionEnded: b.sessionEnd < now,
            sneakPeekDay: day(g.sneakPeekSentAt),
            picksDay: day(g.picksSentAt),
            closesDay: day(g.closesAt),
            chosen: mine.length,
            sent,
            toFinish: finishedFor(mine.filter((p) => p.sentAt)),
            total: limit?.total ?? null,
            parents: numbers && parentsLine({ first: parent("first"), second: parent("second") }),
            late: delivered && g.deliveredAt ? pendingExtras(mine, [g.deliveredAt, g.extrasReadyAt]) : 0,
            round: Math.max(1, ...mine.flatMap((p) => (p.sentAt ? [roundOfPick({ roundNo: p.roundNo, sentAt: p.sentAt }, g.deliveredAt)] : []))),
            finalCount,
            paid,
          },
          today,
        );
        if (!place || (editorId && place.lane !== "edit" && place.lane !== "ready")) return null;
        return {
          reference: b.bookingReference,
          ...place,
          title: g.folderName ?? (b.babyName?.trim() ? `Baby ${b.babyName.trim()}` : b.parentName),
          parentName: b.parentName,
          bundleName: b.packageName,
          sessionDate: b.sessionDate,
          editor: editorOf.get(b.id)?.name ?? null,
        };
      }),
  );
  const order = (i: GalleryBoardItem) => LANES.findIndex((l) => l.id === i.lane);
  const sorted = items
    .filter((i): i is GalleryBoardItem => Boolean(i))
    // in a lane: late ones first, then by shoot date (oldest first); delivered and closed: newest first
    .sort((a, z) => order(a) - order(z) || Number(z.urgent) - Number(a.urgent) || (a.lane === "delivered" || a.lane === "closed" ? z.sessionDate.localeCompare(a.sessionDate) : a.sessionDate.localeCompare(z.sessionDate)));
  let closedLeft = CLOSED_SHOWN;
  return { ready: true, items: sorted.filter((i) => i.lane !== "closed" || closedLeft-- > 0) };
}
