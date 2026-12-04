/** Client gallery (brief 09): what the owner area shows. No server imports (used by /admin in the browser). */

/**
 * The family's OneDrive folder on their card:
 * "made" on booking confirmation (or "Make it now"), "linked" = an existing Clients/* folder the owner chose,
 * "failed" = the last try didn't work (the daily check tries again), "none" = nothing made yet (bookings from before),
 * "gone" = it was there but OneDrive can't find it any more (deleted).
 */
export type ClientFolderState = "made" | "linked" | "failed" | "none" | "gone";

export interface ClientFolderView {
  state: ClientFolderState;
  /** The folder's name now ("Baby Mateo"), or the last one we saw. */
  name: string | null;
  webUrl: string | null;
  /** The sneak peek folder: its link and how many photos are in it (null when OneDrive didn't answer). */
  peek: { webUrl: string | null; count: number | null } | null;
  /** For the owner when something failed (no customer data). */
  error: string | null;
}

/** The family's gallery on their card (brief 09, switch on). */
export interface AdminGalleryView {
  stage: "new" | FamilyStage;
  /** "Photos they can choose": the owner's number (null = the bundle's), the bundle's, extra photos bought, the total. */
  limit: { owner: number | null; bundle: number | null; extras: number; total: number; full: boolean };
  watermark: boolean;
  sneakPeekSentAt: string | null;
  picksSentAt: string | null;
  /** Their picks (sent ones can't change until the owner unlocks them). */
  picks: { id: string; name: string; sent: boolean }[];
  /** OneDrive → <family>/Their picks: its link and how many photos are in it (null until the first picks). */
  picksFolder: { webUrl: string | null; count: number | null } | null;
}

export interface ClientGalleryView {
  /** The "Client gallery" switch in /admin → Settings. */
  enabled: boolean;
  /** The site can reach OneDrive (Microsoft settings are there). */
  connected: boolean;
  folder: ClientFolderView;
  /** Null until the family has a gallery row (made with the folder). */
  gallery: AdminGalleryView | null;
}

/** One family folder in Tiny Humans/Clients (the "Change folder" list). */
export interface ClientFolderChoice {
  id: string;
  name: string;
}

/** The steps a family sees (a gallery is "new" until the sneak peek is sent: not open yet). */
export type FamilyStage = "peek" | "editing" | "final" | "closed";

/** A gallery the signed-in parent can open ("Your galleries" when there's more than one). */
export interface FamilyGalleryItem {
  id: string;
  babyName: string | null;
  sessionDate: string;
  stage: FamilyStage;
}

/** What /gallery shows the family. Photos are our own URLs (/api/gallery/photo/<id>?g=<gallery>), never OneDrive's. */
export interface FamilyGallery {
  id: string;
  stage: FamilyStage;
  babyName: string | null;
  /** The parent's first name. */
  parentName: string;
  sessionDate: string;
  bundleName: string;
  /** How many photos they can choose in all (the bundle's or the owner's number + extra photos bought). */
  limit: number;
  /** The full gallery was bought: nothing to choose. */
  full: boolean;
  /** Choosing is open now (the sneak peek, or extra photos bought after sending). */
  choosing: boolean;
  /** Sneak peek photos, A to Z, with the section (subfolder) each is in. */
  photos: { id: string; section: string | null }[];
  sections: string[];
  /** Every chosen photo, and the ones already sent (they can't change). */
  picks: string[];
  sent: string[];
  /** "Want more than N? Add photos" (the photo extras page), while it offers something. */
  extrasUrl: string | null;
}
