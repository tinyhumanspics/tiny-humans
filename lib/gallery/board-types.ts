/** /admin → Families → Galleries (owner, Dec 19): every family's gallery, sorted by what's next. No server imports. */

/** The lanes, top to bottom: what needs the owner first. */
export type GalleryLane = "peek" | "edit" | "ready" | "waiting" | "delivered" | "closed";

export const LANES: { id: GalleryLane; label: string; hot: boolean }[] = [
  { id: "peek", label: "Send the sneak peek", hot: true },
  { id: "edit", label: "To edit", hot: true },
  { id: "ready", label: "Ready to deliver", hot: true },
  { id: "waiting", label: "Waiting for their picks", hot: false },
  { id: "delivered", label: "Delivered", hot: false },
  { id: "closed", label: "Closed", hot: false },
];

export interface GalleryBoardItem {
  reference: string;
  lane: GalleryLane;
  /** Their OneDrive folder's name ("Baby Mateo"), else the baby's, else the parent's. */
  title: string;
  parentName: string;
  bundleName: string;
  sessionDate: string;
  /** One line on where it is: "25 photos · due Dec 23", "12 of 25 chosen · sneak peek sent Dec 15". */
  detail: string;
  /** "Due in 2 days", "1 day late" (To edit), for the tag on the right. */
  tag: string | null;
  urgent: boolean;
  /** Who edits their photos (owner, Dec 18), when someone does. */
  editor: string | null;
}

export interface GalleryBoard {
  /** False without the database (or before the gallery tables). */
  ready: boolean;
  items: GalleryBoardItem[];
}
