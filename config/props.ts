/**
 * The props a family picks for their looks after Cozy Wrap (owner, Dec 15): Cozy Wrap is the signature pose of every
 * bundle, and each look after it gets ONE of these, never several. Our Little Story (2 looks) picks one, Our Family
 * Story (3 looks) picks two; Little Moments (1 look) and Tiny Life at Home (no backdrops) pick none. Names live in
 * messages (emails.props.names, bookingFlow.details.props.names).
 */
export const PROPS = ["nest", "swing", "bed"] as const;

export type PropId = (typeof PROPS)[number];

/** How many props a bundle gets: one per look after Cozy Wrap (its setups count, from setupsOf, minus one). */
export const propsAllowed = (setups: number) => Math.max(0, setups - 1);

/** Saved props that are still offered, in the list's order. */
export const offeredProps = (ids: readonly string[]): PropId[] => PROPS.filter((p) => ids.includes(p));
