import { SNEAK_PEEK_LOOKBACK_DAYS } from "@/config/todo";
import { addDaysKey } from "@/lib/booking/timezone";
import { deliveryDue, monthDay } from "@/lib/todo/rules";
import type { GalleryLane } from "./board-types";

/** What one gallery's place on the Galleries page is worked out from (owner, Dec 19). Dates are studio date keys. */
export interface BoardFacts {
  stage: string;
  /** Day 90 after delivery has passed (or marked closed). */
  closed: boolean;
  /** Its sneak peek and picks went to OneDrive's Recycle bin ("Clean up the folder", owner, Dec 19). */
  cleanedUp: boolean;
  finalOnly: boolean;
  /** Full edited gallery (the owner's switch, or bought on /extras): nothing to choose. */
  full: boolean;
  /** Their sneak peek went out with a Pixieset link: they finish on Pixieset (their card in Leads). */
  pixieset: boolean;
  hasFolder: boolean;
  sessionDate: string;
  sessionEnded: boolean;
  sneakPeekDay: string | null;
  picksDay: string | null;
  closesDay: string | null;
  /** Picks chosen (sent or not), and sent. */
  chosen: number;
  sent: number;
  /** Finished photos the sent ones make (finishedFor). */
  toFinish: number;
  /** How many they can choose (null when not worked out). */
  total: number | null;
  /** Two parents who split the photos (owner, Dec 27): where each one is (parentsLine); null = one list. */
  parents?: string | null;
  /** Picks sent after delivery that aren't marked ready yet. */
  late: number;
  /** Their latest round (owner, Dec 19): the one those late picks are in. */
  round: number;
  /** Photos in Finished pictures (null when not asked or OneDrive didn't answer). */
  finalCount: number | null;
  /** Paid in full (null when not asked). */
  paid: boolean | null;
}

export interface BoardPlace {
  lane: GalleryLane;
  detail: string;
  tag: string | null;
  urgent: boolean;
}

const photos = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/**
 * Where a gallery goes on the Galleries page, and its line (owner, Dec 19: "one list, sorted by what's next"). Null =
 * not on the page (finishing on Pixieset, or the shoot hasn't happened / was too long ago to need a sneak peek now).
 */
export function boardPlace(f: BoardFacts, today: string): BoardPlace | null {
  if (f.pixieset) return null;
  const place = (lane: GalleryLane, detail: string, tag: string | null = null, urgent = false): BoardPlace => ({ lane, detail, tag, urgent });
  if (f.closed) return place("closed", f.closesDay ? `Closed ${monthDay(f.closesDay)}` : "Closed", f.hasFolder && !f.cleanedUp ? "Clean up" : null);
  if (f.stage === "final") {
    if (f.late > 0) return place("edit", `Round ${f.round}: ${photos(f.late)} more to edit`);
    return place("delivered", [f.closesDay && `Open until ${monthDay(f.closesDay)}`, f.paid === null ? null : f.paid ? "Paid" : "Balance not paid"].filter(Boolean).join(" · "));
  }
  const inFinished = f.finalCount ? ` · ${f.finalCount} in Finished pictures` : "";
  if (f.finalOnly) return place("edit", `Picks on Pixieset${inFinished}`);
  if (f.full) return f.sessionEnded ? place("edit", `Full gallery: every photo${inFinished}`) : null;
  if (f.stage === "editing" && f.picksDay) {
    const w = deliveryDue(f.picksDay, today);
    if (f.finalCount != null && f.sent > 0 && f.finalCount >= f.toFinish) return place("ready", `${f.finalCount} of ${f.toFinish} in Finished pictures`);
    const done = f.finalCount ? ` · ${f.finalCount} of ${f.toFinish} in Finished` : "";
    return place("edit", `${photos(f.sent)} · due ${monthDay(w.due)}${done}`, w.tag, w.urgent);
  }
  if (f.stage === "peek") {
    const chosen = f.total ? `${f.chosen} of ${f.total} chosen` : `${f.chosen} chosen`;
    if (f.parents) return place("waiting", f.picksDay ? `Reopened: choosing again · ${f.parents}` : f.parents, f.sent ? "1 of 2 sent" : null);
    return place("waiting", f.picksDay ? `Reopened: choosing again · ${chosen}` : `${chosen}${f.sneakPeekDay ? ` · sneak peek sent ${monthDay(f.sneakPeekDay)}` : ""}`);
  }
  if (f.stage === "new" && f.sessionEnded && f.sessionDate >= addDaysKey(today, -SNEAK_PEEK_LOOKBACK_DAYS)) {
    return place("peek", `Shoot ${monthDay(f.sessionDate)}${f.hasFolder ? "" : " · folder not made yet"}`);
  }
  return null;
}
