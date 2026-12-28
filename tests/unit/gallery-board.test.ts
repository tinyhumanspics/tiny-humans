import { describe, expect, test } from "vitest";
import { boardPlace, type BoardFacts } from "@/lib/gallery/board-rules";

/** Families → Galleries (owner, Dec 19): every gallery in one lane, with its line. */
const today = "2026-12-19";
const facts = (over: Partial<BoardFacts> = {}): BoardFacts => ({
  stage: "new",
  closed: false,
  cleanedUp: false,
  finalOnly: false,
  full: false,
  pixieset: false,
  hasFolder: true,
  sessionDate: "2026-12-17",
  sessionEnded: true,
  sneakPeekDay: null,
  picksDay: null,
  closesDay: null,
  chosen: 0,
  sent: 0,
  toFinish: 25,
  total: 25,
  late: 0,
  round: 1,
  finalCount: null,
  paid: null,
  ...over,
});

describe("the lane each gallery goes in", () => {
  test("after the shoot: Send the sneak peek (not before it, not two weeks later)", () => {
    expect(boardPlace(facts(), today)).toEqual({ lane: "peek", detail: "Shoot Dec 17", tag: null, urgent: false });
    expect(boardPlace(facts({ hasFolder: false }), today)?.detail).toBe("Shoot Dec 17 · folder not made yet");
    expect(boardPlace(facts({ sessionEnded: false }), today)).toBeNull();
    expect(boardPlace(facts({ sessionDate: "2026-12-01" }), today)).toBeNull();
  });

  test("sneak peek out: Waiting for their picks, with how many they chose", () => {
    expect(boardPlace(facts({ stage: "peek", sneakPeekDay: "2026-12-15", chosen: 12 }), today)).toMatchObject({ lane: "waiting", detail: "12 of 25 chosen · sneak peek sent Dec 15" });
    // reopened before delivery: choosing again
    expect(boardPlace(facts({ stage: "peek", picksDay: "2026-12-16", chosen: 25 }), today)?.detail).toBe("Reopened: choosing again · 25 of 25 chosen");
  });

  test("picks in: To edit with the delivery day; Ready to deliver once Finished pictures has them all", () => {
    expect(boardPlace(facts({ stage: "editing", picksDay: "2026-12-18", sent: 25, finalCount: 0 }), today)).toEqual({ lane: "edit", detail: "25 photos · due Dec 23", tag: "Due in 4 days", urgent: false });
    expect(boardPlace(facts({ stage: "editing", picksDay: "2026-12-10", sent: 25, finalCount: 20 }), today)).toEqual({ lane: "edit", detail: "25 photos · due Dec 15 · 20 of 25 in Finished", tag: "4 days late", urgent: true });
    expect(boardPlace(facts({ stage: "editing", picksDay: "2026-12-18", sent: 25, finalCount: 25 }), today)).toMatchObject({ lane: "ready", detail: "25 of 25 in Finished pictures" });
    // OneDrive didn't answer: it stays in To edit
    expect(boardPlace(facts({ stage: "editing", picksDay: "2026-12-18", sent: 25, finalCount: null }), today)?.lane).toBe("edit");
    // two of the 25 also in black and white (owner, Dec 27): 27 finished photos
    expect(boardPlace(facts({ stage: "editing", picksDay: "2026-12-18", sent: 25, toFinish: 27, finalCount: 25 }), today)).toMatchObject({ lane: "edit", detail: "25 photos · due Dec 23 · 25 of 27 in Finished" });
    expect(boardPlace(facts({ stage: "editing", picksDay: "2026-12-18", sent: 25, toFinish: 27, finalCount: 27 }), today)?.lane).toBe("ready");
  });

  test("full edited gallery and picks on Pixieset: To edit, no choosing", () => {
    expect(boardPlace(facts({ full: true, finalCount: 40 }), today)).toMatchObject({ lane: "edit", detail: "Full gallery: every photo · 40 in Finished pictures" });
    expect(boardPlace(facts({ full: true, sessionEnded: false }), today)).toBeNull();
    expect(boardPlace(facts({ finalOnly: true }), today)).toMatchObject({ lane: "edit", detail: "Picks on Pixieset" });
    // their sneak peek went out on Pixieset: they finish there, not on this page
    expect(boardPlace(facts({ pixieset: true }), today)).toBeNull();
  });

  test("delivered: open until and paid; new picks after delivery go back to To edit; closed", () => {
    expect(boardPlace(facts({ stage: "final", closesDay: "2027-03-18", paid: true }), today)).toMatchObject({ lane: "delivered", detail: "Open until Mar 18 · Paid" });
    expect(boardPlace(facts({ stage: "final", closesDay: "2027-03-18", paid: false }), today)?.detail).toBe("Open until Mar 18 · Balance not paid");
    expect(boardPlace(facts({ stage: "final", late: 3, round: 2 }), today)).toMatchObject({ lane: "edit", detail: "Round 2: 3 photos more to edit" });
    expect(boardPlace(facts({ stage: "final", closed: true, closesDay: "2026-12-01" }), today)).toMatchObject({ lane: "closed", detail: "Closed Dec 1", tag: "Clean up" });
    expect(boardPlace(facts({ stage: "final", closed: true, closesDay: "2026-12-01", cleanedUp: true }), today)).toMatchObject({ lane: "closed", tag: null });
  });
});
