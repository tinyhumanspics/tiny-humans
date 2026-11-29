/**
 * Backdrops families pick from (owner, Oct 7–8; Beige + Wooden added Oct 7, Pink added Oct 8, Dark Green Oct 12). Shown as swatches on the booking form, the
 * backdrop page and the confirmation/reminder emails; names live in messages (emails.backdrops.names). A color swatch is
 * a soft glow from `glow` (center) to `edge` (email clients without gradients show the solid `color`); `image` is a
 * drawn texture (public/, also attached to emails).
 */
export interface Backdrop {
  id: string;
  color: string;
  glow: string;
  edge: string;
  image?: string;
  /** Not offered for now: families can't pick it, but a pick made before still shows on their booking. */
  retired?: boolean;
}

export const BACKDROPS = [
  // navy now (owner, Nov 28: the real backdrop is a darker blue); same id, so picks saved before stay valid
  { id: "blueAura", color: "#22385e", glow: "#3a5786", edge: "#16263f" },
  { id: "burgundy", color: "#75293a", glow: "#8e3a4a", edge: "#5c1f2b" },
  // the id is from when this was Dark Green, so picks saved before stay valid; it's a sage green backdrop now (owner, Nov 24)
  { id: "darkGreen", color: "#9caf88", glow: "#bfcdae", edge: "#7d9269" },
  { id: "pink", color: "#d88fa1", glow: "#f2bcc8", edge: "#b96f82" },
  // not offered for now (owner, Nov 24: we don't have it); turn it back on by removing `retired`
  { id: "cream", color: "#efe3cc", glow: "#f7eedd", edge: "#e3d2b4", retired: true },
  { id: "white", color: "#f7f7f4", glow: "#ffffff", edge: "#e7e7e1" },
  { id: "beige", color: "#d3bc99", glow: "#e4d3b8", edge: "#bfa57f" },
  // not offered any more (owner, Nov 28); picks made before still show. Turn it back on by removing `retired`
  { id: "wooden", color: "#9a6a42", glow: "#b07e52", edge: "#7c5233", image: "/backdrops/wooden.jpg", retired: true },
] as const satisfies readonly Backdrop[];

export type BackdropId = (typeof BACKDROPS)[number]["id"];

/** The backdrops families can pick now (the picker, the emails' list of options, what a save accepts). */
export const OFFERED_BACKDROPS: readonly Backdrop[] = BACKDROPS.filter((b: Backdrop) => !b.retired);
export const OFFERED_BACKDROP_IDS = OFFERED_BACKDROPS.map((b) => b.id) as [BackdropId, ...BackdropId[]];

/** Saved picks without the ones not offered any more (they choose again when they reopen their picks). */
export const offeredOnly = (ids: readonly string[]) => ids.filter((id) => OFFERED_BACKDROPS.some((b) => b.id === id));

/** A bundle whose details say "No backdrops" / "Sin fondos" (Tiny Life at Home, owner Nov 28: candid, no posed setups). */
const NO_BACKDROPS = /\bno\s+backdrops?\b|\bsin\s+fondos?\b/i;

/**
 * How many backdrops a bundle gets: one per setup/montaje in its localized details, at least 1, at most 3; 0 for a
 * bundle without backdrops (nothing to pick, no backdrop asks).
 */
export function setupsOf(texts: (string | null | undefined)[]): number {
  if (texts.some((t) => t && NO_BACKDROPS.test(t))) return 0;
  for (const t of texts) {
    const n = Number(t?.match(/(\d+)\s*(?:set-?ups?|montajes?)/i)?.[1]);
    if (n > 0) return Math.min(n, 3);
  }
  return 1;
}

/** A candid at-home session (no backdrops): its own wording in the emails and pages, listed after the newborn bundles. */
export const isLifestyle = (texts: (string | null | undefined)[]) => setupsOf(texts) === 0;
