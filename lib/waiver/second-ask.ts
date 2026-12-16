import { photosConsentOf, placesLine, shareAnswerOf, type PortfolioAnswer, type WaiverUses } from "./text";

/** A release of the booking: the active one, or one a newer signature replaced. */
export interface AskRelease {
  active: boolean;
  signedAt: Date;
  uses: WaiverUses;
}

/** The second ask's answer: none yet, "No, thanks" in the gallery, or what they chose in the release they signed after it. */
export interface SecondAsk {
  answer: "waiting" | "declined" | PortfolioAnswer;
  at: Date | null;
  /** A yes from v5 on (Dec 16): which places, "Website: Yes · Instagram: No". */
  where?: string;
}

/**
 * The second ask (owner, Dec 13): a family who kept their photos private is asked once more, in their gallery, after
 * they've seen their photos and sent their picks. Null = never asked: they said yes the first time (with or without the
 * baby's face), never signed, or took the release back ("Keep their photos private" in Leads).
 */
export function secondAskOf({ picksSentAt, declinedAt, releases }: { picksSentAt: Date | null; declinedAt: Date | null; releases: AskRelease[] }): SecondAsk | null {
  const active = releases.find((r) => r.active);
  if (!picksSentAt || !active) return null;
  const [before] = releases.filter((r) => r.signedAt < picksSentAt).sort((a, b) => b.signedAt.getTime() - a.signedAt.getTime());
  if (!before || photosConsentOf(before.uses)) return null;
  if (active !== before) {
    const answer = shareAnswerOf(active.uses);
    return answer === "private" ? { answer, at: active.signedAt } : { answer, at: active.signedAt, where: placesLine(active.uses) };
  }
  return declinedAt ? { answer: "declined", at: declinedAt } : { answer: "waiting", at: null };
}
