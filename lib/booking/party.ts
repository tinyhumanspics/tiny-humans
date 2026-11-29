import type { Booking } from "@/lib/db/schema";

const PARTY_GROUPS: Record<string, string> = { parents: "Parents", siblings: "Siblings", grandparents: "Grandparents", other: "Other family" };

/**
 * What a family with a tiny movie told us on their link (owner, Nov 28), for /admin and the shoot sheet:
 * "The Morales Family · 6 people · Parents, Siblings"; null when they haven't said yet.
 */
export const partyLine = (r: Pick<Booking, "familyName" | "partySize" | "partyGroups">) =>
  [r.familyName?.trim(), r.partySize ? `${r.partySize} people` : "", (r.partyGroups ?? []).map((g) => PARTY_GROUPS[g] ?? g).join(", ")].filter(Boolean).join(" · ") || null;
