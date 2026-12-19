import { choseAgain } from "./limit";

/**
 * Rounds (owner, Dec 19: "how would it work if they pay for more"): every time a family chooses photos is a round.
 * Round 1 is their first picks (changed picks stay Round 1); after delivery, each new batch of photos to edit (bought,
 * or free when the owner reopens their sneak peek) is the next round, until he emails "your extra photos are ready".
 * Pure: unit tested.
 */

export interface PickRound {
  n: number;
  photos: number;
  /** When they last sent photos in this round. */
  sentAt: string;
  /** Round 1: delivered. Later rounds: "your extra photos are ready" was emailed after they sent them. */
  done: boolean;
  /** Round 1 only: they changed their picks (Reopen sneak peek) and sent them again. */
  changed: boolean;
}

interface Sent {
  roundNo: number | null;
  sentAt: Date | null;
}

interface Marks {
  deliveredAt: Date | null;
  extrasReadyAt: Date | null;
}

/** A sent pick's round: its own number, or for picks sent before rounds, 1 before delivery and 2 after. */
export const roundOfPick = (p: { roundNo: number | null; sentAt: Date }, deliveredAt: Date | null) => p.roundNo ?? (deliveredAt && p.sentAt > deliveredAt ? 2 : 1);

/**
 * The round the picks they send now belong to: 1 until delivery. After it, the round still being edited (photos sent
 * since delivery or since "your extra photos are ready"), or a new one (`fresh`: it gets its own folder).
 */
export function roundForSend(picks: Sent[], g: Marks): { round: number; fresh: boolean } {
  if (!g.deliveredAt) return { round: 1, fresh: false };
  const sent = picks.flatMap((p) => (p.sentAt ? [{ roundNo: p.roundNo, sentAt: p.sentAt }] : []));
  const last = Math.max(1, ...sent.map((p) => roundOfPick(p, g.deliveredAt)));
  const since = Math.max(g.deliveredAt.getTime(), g.extrasReadyAt?.getTime() ?? 0);
  const open = last > 1 && sent.some((p) => p.sentAt.getTime() > since);
  return open ? { round: last, fresh: false } : { round: last + 1, fresh: true };
}

/** Every round they sent, oldest first. */
export function roundsOf(picks: Sent[], g: Marks & { picksSentAt: Date | null }): PickRound[] {
  const by = new Map<number, Date[]>();
  for (const p of picks) {
    if (!p.sentAt) continue;
    const n = roundOfPick({ roundNo: p.roundNo, sentAt: p.sentAt }, g.deliveredAt);
    by.set(n, [...(by.get(n) ?? []), p.sentAt]);
  }
  return [...by]
    .sort((a, b) => a[0] - b[0])
    .map(([n, dates]) => {
      const last = new Date(Math.max(...dates.map(Number)));
      return {
        n,
        photos: dates.length,
        sentAt: last.toISOString(),
        done: n === 1 ? Boolean(g.deliveredAt) : Boolean(g.extrasReadyAt && last <= g.extrasReadyAt),
        changed: n === 1 && choseAgain(g.picksSentAt, dates),
      };
    });
}
