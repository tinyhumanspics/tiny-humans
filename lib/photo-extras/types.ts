/**
 * Photo extras after the session (owner, Nov 20): extra edited photos (capped per booking), the full gallery
 * (color-corrected and retouched) and the unedited files. Prices and promises are the owner's, from /admin → Pricing.
 * Shared by the server, the extras page and /admin (no server-only imports).
 */
export interface ExtrasSettings {
  enabled: boolean;
  extraPhotoCents: number;
  /** Most extra edited photos per booking, across all its orders. */
  maxExtras: number;
  fullGalleryCents: number;
  rawFilesCents: number;
  /** Days the page stays open after the sneak-peek email. */
  openDays: number;
  extrasDeliveryHours: number;
  fullDeliveryDays: number;
  rawDeliveryHours: number;
  /** Black and white picks (owner, Dec 20): how many are free per family, and the price of each one after that. */
  bwFree: number;
  bwPhotoCents: number;
}

export type ExtraKind = "extra_photos" | "full_gallery" | "unedited_files";
export const EXTRA_KINDS: readonly ExtraKind[] = ["extra_photos", "full_gallery", "unedited_files"];

/**
 * When a line arrives, as promised when it was bought (owner, Nov 20). Extra photos ordered before the finished gallery
 * is delivered come with it, on the time first promised (`withGallery`); after it, they take `amount` more hours.
 */
export interface Delivery {
  amount: number;
  unit: "hours" | "days";
  withGallery?: boolean;
}

/** When each option would arrive if bought now. */
export interface Deliveries {
  extras: Delivery;
  full: Delivery;
  raw: Delivery;
}

/** One line of an order, copied in at checkout. */
export interface ExtraLine {
  kind: ExtraKind;
  quantity: number;
  unitCents: number;
  totalCents: number;
  delivery: Delivery;
}

/** What the family picks on the page. */
export interface ExtrasChoice {
  extras: number;
  full: boolean;
  raw: boolean;
}

/** What earlier paid orders already bought. */
export interface ExtrasBought {
  extras: number;
  /** Paid for extra photos so far (it's taken off the full gallery). */
  extrasPaidCents: number;
  full: boolean;
  raw: boolean;
}

/**
 * The gallery's "Want more?" box (owner, Dec 20: on the sneak peek and the finished gallery), while their extras page is
 * open: what they can still buy and its price. Each option opens the extras page with it picked (`pick`).
 */
export interface GalleryExtras {
  url: string;
  /** Each extra edited photo, and how many more they can buy (0: none left). */
  photoCents: number;
  photosLeft: number;
  /** The full gallery, less what they already paid for extra photos; null once it's theirs. */
  fullCents: number | null;
  /** The unedited RAW files; null once they're theirs. */
  rawCents: number | null;
}

/** What's still on offer for a booking. */
export interface ExtrasLeft {
  extrasLeft: number;
  canFull: boolean;
  canRaw: boolean;
  /** Taken off the full gallery: what they already paid for extra photos. */
  fullCreditCents: number;
  nothingLeft: boolean;
}

/** An order as /admin → Leads shows it. */
export interface LeadExtrasOrder {
  id: string;
  lines: ExtraLine[];
  creditCents: number;
  totalCents: number;
  note: string | null;
  status: "open" | "paid" | "refunded";
  createdAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
}

/** The extras page's state (GET /api/extras). */
export type ExtrasView =
  | { state: "invalid" }
  | { state: "closed" }
  | {
      state: "open" | "nothing" | "paid";
      firstName: string;
      bundleName: string;
      /** The bundle's edited photos ("20"). */
      included: string | null;
      prices: Pick<ExtrasSettings, "extraPhotoCents" | "maxExtras" | "fullGalleryCents" | "rawFilesCents">;
      left: ExtrasLeft;
      delivery: Deliveries;
      /** Shown after paying ("paid"): the newest paid order. */
      paidOrder?: { lines: ExtraLine[]; creditCents: number; totalCents: number };
      /** They bought extra photos and choose them in their gallery (/gallery), not on Pixieset or by text. */
      chooseInGallery?: boolean;
    };
