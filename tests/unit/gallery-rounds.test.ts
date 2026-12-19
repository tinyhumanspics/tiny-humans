import { describe, expect, test } from "vitest";
import { roundForSend, roundsOf } from "@/lib/gallery/rounds";

const d = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, day, hour));
const pick = (day: number, roundNo: number | null = null, hour = 12) => ({ roundNo, sentAt: d(day, hour) });

describe("rounds (owner, Dec 19)", () => {
  test("Round 1 until delivery, extras sent while editing too", () => {
    expect(roundForSend([], { deliveredAt: null, extrasReadyAt: null })).toEqual({ round: 1, fresh: false });
    expect(roundForSend([pick(14, 1)], { deliveredAt: null, extrasReadyAt: null })).toEqual({ round: 1, fresh: false });
  });

  test("after delivery: a new round, the same one while it's being edited, the next one after 'your extra photos are ready'", () => {
    const g = { deliveredAt: d(15), extrasReadyAt: null };
    const first = [pick(14, 1), pick(14, 1)];
    expect(roundForSend(first, g)).toEqual({ round: 2, fresh: true });
    const more = [...first, pick(16, 2)];
    expect(roundForSend(more, g)).toEqual({ round: 2, fresh: false });
    expect(roundForSend(more, { ...g, extrasReadyAt: d(17) })).toEqual({ round: 3, fresh: true });
  });

  test("picks sent before rounds: 1 before delivery, 2 after", () => {
    const g = { deliveredAt: d(15), extrasReadyAt: d(17) };
    expect(roundForSend([pick(14), pick(16)], g)).toEqual({ round: 3, fresh: true });
    expect(roundsOf([pick(14), pick(14), pick(16), { roundNo: null, sentAt: null }], { ...g, picksSentAt: d(14) })).toEqual([
      { n: 1, photos: 2, sentAt: d(14).toISOString(), done: true, changed: false },
      { n: 2, photos: 1, sentAt: d(16).toISOString(), done: true, changed: false },
    ]);
  });

  test("each round: photos, last sent, to edit or done; Round 1 says when they changed their picks", () => {
    const g = { deliveredAt: d(15), extrasReadyAt: d(17), picksSentAt: d(13) };
    const rounds = roundsOf([pick(14, 1), pick(14, 1), pick(16, 2), pick(18, 3), pick(18, 3, 13)], g);
    expect(rounds.map((r) => [r.n, r.photos, r.done, r.changed])).toEqual([
      [1, 2, true, true],
      [2, 1, true, false],
      [3, 2, false, false],
    ]);
    expect(rounds[2].sentAt).toBe(d(18, 13).toISOString());
    expect(roundsOf([pick(14, 1)], { deliveredAt: null, extrasReadyAt: null, picksSentAt: d(14) })[0]).toMatchObject({ done: false, changed: false });
  });
});
