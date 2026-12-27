import { bwCharge, type BwTerms, type PickLimit } from "./limit";

/**
 * Two parents on one gallery (owner, Dec 27: "we don't know if they live together or not"): who booked ("first") and the
 * second parent the owner added. They pick together (one list, one number), or split the photos: each has their own
 * number, hearts, black and white and Send, and nobody can change the other's. Pure: unit tested.
 */
export type Who = "first" | "second";

export const other = (who: Who): Who => (who === "first" ? "second" : "first");
export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** The gallery's second parent, when there is one. */
export interface SecondParent {
  secondName: string | null;
  secondEmail: string | null;
  secondSplit: boolean;
  secondPickLimit: number | null;
}
export const hasSecond = (g: SecondParent): g is SecondParent & { secondName: string; secondEmail: string } => Boolean(g.secondName && g.secondEmail);
export const isSplit = (g: SecondParent) => hasSecond(g) && g.secondSplit;

/**
 * One parent's own number when they split: the second parent's is the owner's, the first one keeps the rest of `all`.
 * Extra photos go to whoever bought them (`extras`: this parent's).
 */
export function shareOf(all: PickLimit, who: Who, secondNumber: number, extras: number): PickLimit {
  const second = Math.min(Math.max(0, secondNumber), all.base);
  const base = who === "second" ? second : all.base - second;
  return { base, extras, total: base + extras, full: all.full };
}

/** The picks this parent sees as their own: all of them together, only theirs when they split. */
export const ownPicks = <T extends { who: Who }>(picks: T[], who: Who, split: boolean): T[] => (split ? picks.filter((p) => p.who === who) : picks);

/**
 * The step this parent is on. When they split, each goes at their own pace: whoever sent theirs sees "We're editing"
 * and the other one still chooses, also after the owner started editing without them.
 */
export function stageFor(stage: string, o: { split: boolean; sent: number; number: number }): string {
  if (!o.split || (stage !== "peek" && stage !== "editing")) return stage;
  return o.sent > 0 ? "editing" : o.number > 0 ? "peek" : stage;
}

/** Everyone who chooses has sent theirs: time to edit. Together, one Send is enough. */
export const allIn = (picks: { who: Who; sentAt: Date | null }[], split: boolean, numbers: Record<Who, number>): boolean =>
  !split || (["first", "second"] as const).every((w) => numbers[w] === 0 || picks.some((p) => p.who === w && p.sentAt));

/** Black and white picks past the free ones. When they split, each parent gets the free ones, so nobody pays for the other. */
export function bwPast(picks: { who: Who; bw: boolean }[], split: boolean, terms: BwTerms): number {
  const count = (w: Who) => ownPicks(picks, w, split).filter((p) => p.bw).length;
  return split ? bwCharge(count("first"), terms).extra + bwCharge(count("second"), terms).extra : bwCharge(count("first"), terms).extra;
}

/** Where each parent is, for the owner: "Maria sent 10 · Daniel 4 of 10 chosen". */
export const parentsLine = (parents: Record<Who, { name: string; number: number; chosen: number; sent: number }>): string =>
  (["first", "second"] as const).map((w) => (parents[w].sent ? `${parents[w].name} sent ${parents[w].sent}` : `${parents[w].name} ${parents[w].chosen} of ${parents[w].number} chosen`)).join(" · ");
