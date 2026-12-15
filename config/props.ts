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

/**
 * Extra looks (owner, Dec 15): a family on a bundle with props can add another prop as an extra look ($75 with 3 more
 * photos, /admin -> Pricing, bundle_addons kind "extra_look"); never Little Moments or Tiny Life at Home. Each prop
 * past the included ones is one extra look.
 */
export const extraLooksOf = (props: number, included: number) => Math.max(0, props - included);

/** The most props a booking can hold: every prop when extra looks are on, else the included ones. */
export const maxProps = (included: number, extrasOn: boolean) => (extrasOn && included > 0 ? PROPS.length : included);

/** Saved props that are still offered, in the list's order. */
export const offeredProps = (ids: readonly string[]): PropId[] => PROPS.filter((p) => ids.includes(p));
