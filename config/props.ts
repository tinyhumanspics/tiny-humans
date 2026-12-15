/**
 * The props a family picks for their looks after Cozy Wrap (owner, Dec 15): Cozy Wrap is the signature pose of every
 * bundle, and each look after it gets ONE of these, never several. Our Little Story (2 looks) picks one, Our Family
 * Story (3 looks) picks two; Little Moments (1 look) and Tiny Life at Home (no backdrops) pick none. Names live in
 * messages (emails.props.names, bookingFlow.details.props.names).
 */
export const PROPS = ["nest", "swing", "bed"] as const;

export type PropId = (typeof PROPS)[number];

/**
 * Every look the owner can tap in Leads (owner, Dec 15): Cozy Wrap and the three props. Cozy Wrap is a look of its own
 * only for Tiny Life at Home (no posed looks included), where each one he adds is an extra look on their pay link.
 */
export const LOOKS = ["wrap", ...PROPS] as const;

export type LookId = (typeof LOOKS)[number];

/** The looks that can be picked for a bundle: the props after Cozy Wrap, all four with no posed looks (Tiny Life), none with one look (Little Moments). */
export const lookChoices = (setups: number): readonly LookId[] => (setups === 0 ? LOOKS : setups > 1 ? PROPS : []);

/** How many props a bundle gets: one per look after Cozy Wrap (its setups count, from setupsOf, minus one). */
export const propsAllowed = (setups: number) => Math.max(0, setups - 1);

/**
 * Extra looks (owner, Dec 15): a family on a bundle with props can add another prop as an extra look ($75 with 5 more
 * photos, /admin -> Pricing, bundle_addons kind "extra_look"); never Little Moments. On Tiny Life at Home only the
 * owner adds looks (Leads). Each look past the included ones is one extra look.
 */
export const extraLooksOf = (props: number, included: number) => Math.max(0, props - included);

/** The most props a booking can hold: every prop when extra looks are on, else the included ones. */
export const maxProps = (included: number, extrasOn: boolean) => (extrasOn && included > 0 ? PROPS.length : included);

/** Saved props that are still offered, in the list's order. */
export const offeredProps = (ids: readonly string[]): PropId[] => PROPS.filter((p) => ids.includes(p));
