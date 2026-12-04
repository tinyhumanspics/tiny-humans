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

export interface ClientGalleryView {
  /** The "Client gallery" switch in /admin → Settings. */
  enabled: boolean;
  /** The site can reach OneDrive (Microsoft settings are there). */
  connected: boolean;
  folder: ClientFolderView;
}

/** One family folder in Tiny Humans/Clients (the "Change folder" list). */
export interface ClientFolderChoice {
  id: string;
  name: string;
}
