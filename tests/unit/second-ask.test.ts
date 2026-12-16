import { describe, expect, test } from "vitest";
import { secondAskOf, type AskRelease } from "@/lib/waiver/second-ask";
import { WAIVER_USES, type WaiverUse, type WaiverUses } from "@/lib/waiver/text";

/** The second ask (owner, Dec 13): who is asked again in their gallery after they send their picks, and what they said. */
const uses = (...yes: WaiverUse[]) => Object.fromEntries(WAIVER_USES.map((k) => [k, yes.includes(k)])) as WaiverUses;
const at = (day: number) => new Date(Date.UTC(2026, 11, day, 15));
const release = (day: number, yes: WaiverUse[], active = true): AskRelease => ({ active, signedAt: at(day), uses: uses(...yes) });
const ask = (releases: AskRelease[], over: { picksSentAt?: Date | null; declinedAt?: Date | null } = {}) => secondAskOf({ picksSentAt: at(10), declinedAt: null, ...over, releases });

describe("second ask", () => {
  test("a family who kept their photos private is asked once they sent their picks", () => {
    expect(ask([release(8, [])])).toEqual({ answer: "waiting", at: null });
    // yes to behind the scenes only is still a no to the portfolio
    expect(ask([release(8, ["bts", "btsPhotos"])])).toEqual({ answer: "waiting", at: null });
    expect(ask([release(8, [])], { picksSentAt: null })).toBeNull();
  });

  test("never asked: a yes (also without the baby's face, or on an older release), never signed, or taken back", () => {
    for (const yes of ["portfolio", "faceless", "website", "websiteFaceless", "social", "socialFaceless"] as const) expect(ask([release(8, [yes])])).toBeNull();
    expect(ask([])).toBeNull();
    // "Keep their photos private" in Leads: no active release left
    expect(ask([release(7, [], false)])).toBeNull();
  });

  test("“No, thanks” is kept; a release signed after the picks is their answer, also after a “No, thanks”", () => {
    expect(ask([release(8, [])], { declinedAt: at(10) })).toEqual({ answer: "declined", at: at(10) });
    expect(ask([release(8, [], false), release(11, ["website"])])).toEqual({ answer: "portfolio", at: at(11), where: "Website: Yes · Instagram: No" });
    expect(ask([release(8, [], false), release(11, ["socialFaceless"])], { declinedAt: at(10) })).toEqual({ answer: "faceless", at: at(11), where: "Website: No · Instagram: Yes, NO FACE" });
    expect(ask([release(8, [], false), release(11, ["websiteFaceless", "social"])])).toEqual({ answer: "portfolio", at: at(11), where: "Website: Yes, NO FACE · Instagram: Yes" });
    expect(ask([release(8, [], false), release(11, [])])).toEqual({ answer: "private", at: at(11) });
  });

  test("the last release before the picks counts: a no changed to a yes earlier isn't asked again; first signed after the picks, neither", () => {
    expect(ask([release(7, [], false), release(8, ["portfolio"])])).toBeNull();
    expect(ask([release(7, ["website"], false), release(8, [])])).toEqual({ answer: "waiting", at: null });
    expect(ask([release(11, [])])).toBeNull();
  });
});
