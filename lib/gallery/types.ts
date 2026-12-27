/** Client gallery (brief 09): what the owner area shows. No server imports (used by /admin in the browser). */

import type { AppLocale } from "@/i18n/config";
import type { SecondAsk } from "@/lib/waiver/second-ask";
import type { Who } from "./parents";
import type { PickRound } from "./rounds";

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
  /**
   * "Photos they can choose": the owner's number (null = the bundle's), the bundle's, extra photos bought, the total.
   * `full`: they get every photo edited, by the owner's "Full edited gallery" switch or bought on /extras (`fullBought`).
   */
  limit: { owner: number | null; bundle: number | null; extras: number; total: number; full: boolean; fullBought: boolean };
  /** The owner's "Full edited gallery" switch (owner, Dec 15). */
  fullGallery: boolean;
  /** "Let them download the sneak peek": the original (RAW) files (owner, Dec 15), once paid while `payFirst` is on. */
  peekDownloads: boolean;
  /** "Let them download the finished photos" (owner, Dec 15): off = view only, even after they pay. */
  finalDownloads: boolean;
  /** RAW files: whether they bought them on /extras, and when "your RAW files are ready" was last emailed. */
  raw: { bought: boolean; readyAt: string | null };
  watermark: boolean;
  /** "Ask them to pay first" (owner, Dec 26): the sneak peek opens big, and picks can be sent, once their balance is paid. */
  payFirst: boolean;
  /** "Watermark until they pay" in "3 · Deliver": the logo on the finished photos while the balance isn't paid. */
  finalWatermark: boolean;
  /** Sneak peek and picks on Pixieset, finished photos here ("Deliver on the new site instead", owner, Dec 5). */
  finalOnly: boolean;
  sneakPeekSentAt: string | null;
  picksSentAt: string | null;
  /** The second ask after they sent their picks (null = not asked: lib/waiver/second-ask.ts). */
  secondAsk: { answer: SecondAsk["answer"]; at: string | null; where: string | null } | null;
  /**
   * Their picks (sent ones can't change until the owner unlocks them). `extra`: one of the extra photos they bought.
   * `late`: sent after delivery (it went into New picks). `bw`: they want it in black and white (owner, Dec 20).
   */
  picks: { id: string; name: string; sent: boolean; extra: boolean; late?: boolean; bw?: boolean; who?: Who }[];
  /**
   * The second parent (owner, Dec 27); null = one parent. `split`: each parent has their own number (`number`, and
   * `base` without the extra photos they bought); together it's one list. `email`: what "Email them" sends now (null =
   * nothing yet, they get it with the next one). `error`: their last email didn't go out.
   */
  second?: { name: string; email: string; split: boolean; parents: Record<Who, { name: string; base: number; number: number; chosen: number; sent: number }>; canEmail: "peek" | "gallery" | null; emailedAt: string | null; error: string | null } | null;
  /**
   * OneDrive → <family>/Their picks ("Their picks updated" when they chose again): its name, link and how many photos
   * are in it (null until the first picks). `again`: when they sent the new ones, after "Reopen sneak peek".
   */
  picksFolder: { name: string; webUrl: string | null; count: number | null; again: string | null } | null;
  /** OneDrive → <family>/New picks (owner, Dec 18): what they chose after delivery, the ones to edit now. */
  newPicksFolder?: { name: string; webUrl: string | null; count: number | null } | null;
  /** "3 · Deliver": the Finished pictures folder now, the cover and note, and once delivered, when it closes. */
  final: {
    /** Photos in Finished pictures (null when OneDrive didn't answer). */
    count: number | null;
    webUrl: string | null;
    /** For picking the cover (the first 60). */
    photos: { id: string; name: string }[];
    coverId: string | null;
    note: string | null;
    /** Before delivery: the note written for them, in their language, with their baby's name (owner, Dec 17). */
    notePreset: string | null;
    deliveredAt: string | null;
    closesAt: string | null;
    extrasReadyAt: string | null;
    /** Extra photos they sent after delivery that aren't marked ready yet. */
    pending: number;
  };
  /**
   * "Finalized video" (owner, Dec 12), only for the Tiny Life at Home bundle: its link and the videos in it now (null
   * when OneDrive didn't answer). `mp4`: plays on every phone; a .mov may not.
   */
  video: { webUrl: string | null; files: { name: string; mp4: boolean }[] | null } | null;
  /** What they still owe after the deposit (0 = nothing), and whether the session payment went through. */
  /**
   * Their gallery's address in their language, and a short text with it (owner, Dec 17: "Copy gallery link"). `reopen`
   * (owner, Dec 19): the text for each "Reopen sneak peek" choice, in their language; `more` has "{count}" to fill in,
   * `pay` links their extras page (null without the signing secret).
   */
  /**
   * `withReview` (owner, Dec 19): the gallery text with their review link too, once delivered, until they leave one.
   * `raw` and `extras` (owner, Dec 20): "Then text them" after Send → RAW files or their extra photos.
   */
  link: { url: string; sms: string; withReview: string | null; raw: string; extras: string; reopen: { change: string; more: string; moreOne: string; pay: string | null } };
  /** Folders made from Dec 19: each round of picks has its own (Their picks › Round N). */
  roundFolders: boolean;
  /**
   * "Clean up the folder" (owner, Dec 19): when the sneak peek and picks went to OneDrive's Recycle bin, and whether it
   * can be done now (the gallery has closed). The route turns `can` off for helpers.
   */
  cleanup: { at: string | null; can: boolean };
  /** Every round of picks they sent, oldest first (owner, Dec 19). */
  rounds: PickRound[];
  balance: { dueCents: number; paid: boolean };
  /** Black and white picks (owner, Dec 20): how many are free and the price of each one after that (Pricing → Photo extras). */
  bwTerms: { free: number; priceCents: number } | null;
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

/** After a tap on a photo: their picks, how many they can choose now, the black and white ones, what the other parent chose. */
export type PicksNow = { picks: string[]; limit: number; bw: string[]; theirs: string[] };

/** What /gallery shows the family. Photos are our own URLs (/api/gallery/photo/<id>?g=<gallery>), never OneDrive's. */
export interface FamilyGallery {
  id: string;
  stage: FamilyStage;
  /** When it closed (day 30 after delivery); only for a closed gallery, which shows no photos. */
  closedOn: string | null;
  babyName: string | null;
  /** "Welcome, Mateo"; with `family`, "Welcome, Ana family" (see welcomeName). */
  welcome: { name: string; family: boolean };
  /** The parent's first name. */
  parentName: string;
  sessionDate: string;
  bundleName: string;
  /** How many photos they can choose in all (the bundle's or the owner's number + extra photos bought). */
  limit: number;
  /** The full gallery (bought, or the owner's switch): nothing to choose. */
  full: boolean;
  /** Choosing is open now (the sneak peek, or extra photos bought after sending). */
  choosing: boolean;
  /** Sneak peek photos, A to Z, with the section (subfolder) each is in and its number (photoRef: "DSC01234"), shown under it. */
  photos: { id: string; section: string | null; name: string }[];
  sections: string[];
  /** Every chosen photo, and the ones already sent (they can't change). */
  picks: string[];
  sent: string[];
  /**
   * They still owe their balance and the owner asks them to pay first (owner, Dec 26): what they owe and the pay link.
   * Until it's paid the photos stay small, and sending picks and downloading ask them to pay. Null = nothing waits.
   */
  payFirst?: { cents: number; url: string | null } | null;
  /**
   * Black and white (owner, Dec 20): their picks they want in black and white, how many come free and the price of each
   * one after that. `payUrl`: they paid in full (or pay first), so this pay link opens right after they send and
   * charges just those; null = they go on their balance. Null = not offered.
   */
  bw?: { ids: string[]; free: number; priceCents: number; payUrl: string | null } | null;
  /**
   * Two parents on this gallery (owner, Dec 27): the other one. `second`: the second parent is signed in (the balance,
   * the review and the release belong to who booked). `split`: each has their own number (`limit` is theirs here, the
   * other's is this one's); if not, both share one list. `picks`: what the other one chose. `waiting`: they split and
   * the other one hasn't sent theirs, so editing waits for them. Null = one parent.
   */
  partner?: { name: string; second: boolean; split: boolean; limit: number; picks: string[]; sent: boolean; waiting: boolean } | null;
  /** "Want more photos?" (owner, Dec 20): their extras page, while it's open and has something left to buy. */
  extrasUrl: string | null;
  /** The second ask (owner, Dec 13): the release to sign, while they haven't answered it; null = don't ask. */
  portfolioUrl: string | null;
  /** After the owner delivered: the finished photos and everything around them. */
  final: FamilyFinal | null;
  /**
   * The owner let them download the sneak peek (owner, Dec 15: when they buy the RAW files): how many files, and
   * whether they are camera RAW files (they open in Lightroom or Photoshop, not in a phone's Photos). Null = no.
   */
  originals: { count: number; raw: boolean } | null;
  /**
   * The review asks (owner, Dec 17): "While you wait…" after they send their picks, "Loved your session?" on the
   * delivered gallery. The booking's review form (signed link), and whether they already left a review.
   */
  review: { url: string; done: boolean } | null;
}

/** The delivered gallery (brief 09, session 3). */
export interface FamilyFinal {
  /** The owner's exported photos (OneDrive "Finished pictures"), A to Z, with their section (subfolder) and the number
   * under each one (its file name without the ending, owner, Dec 19: like the sneak peek, so they can tell us which one). */
  photos: { id: string; section: string | null; name: string }[];
  sections: string[];
  /** Their edited video (OneDrive "Finalized video"), with its size in bytes; it opens once `marked` is off. */
  videos: { id: string; size: number }[];
  /** The cover the owner picked (the first photo when none). */
  coverId: string | null;
  /** The owner's note, signed "Adrian & Alondra". */
  note: string | null;
  closesAt: string | null;
  /** Downloads unlock once paid. */
  paid: boolean;
  /** The owner's "Let them download the finished photos" (owner, Dec 15): off = view only, even after they pay. */
  downloads: boolean;
  /** The photos carry the logo (not paid yet, and the owner's switch is on): their URLs ask for the marked copy. */
  marked: boolean;
  /** "Pay my balance" (the booking's payment page) while unpaid. */
  payUrl: string | null;
  favorites: string[];
  /** Extra photos they sent after delivery that the owner hasn't marked ready yet. */
  pending: number;
  /** When extra photos arrive after delivery (Photo extras settings), for "They show up here within N hours". */
  pendingHours: number | null;
  /** "Share with family": the view-only link while it's on. */
  link: string | null;
}

/** /g/<token>: grandparents and family, view only. */
export type FamilyLinkView =
  | { state: "off" | "closed" | "wait" }
  | {
      state: "ok";
      babyName: string | null;
      /** The parents' last name ("The Lopez family shared…"), when we have it. */
      familyName: string | null;
      note: string | null;
      coverId: string | null;
      closesAt: string | null;
      /** Not paid yet (and the owner's switch is on): the photos carry the logo. */
      marked: boolean;
      photos: { id: string; section: string | null }[];
      sections: string[];
      /** The edited video (ids), none while the photos are marked. */
      videos: string[];
    };

/** /admin → Settings, "Try it with a test family" (owner, Dec 4): the one test family there is right now. */
export type TestFamily = { reference: string; parentName: string; email: string; babyName: string | null; locale: AppLocale };
export type TestFamilyInput = { firstName: string; email: string; babyName: string; bundleId: string; locale: AppLocale };
