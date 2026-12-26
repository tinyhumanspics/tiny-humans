import type { CodeTerms } from "./engine";

/** A bundle as customers see it. The live bundles are owner-managed in /admin/pricing and stored in Neon. */
export interface Bundle {
  id: string;
  name: string;
  price: number;
  duration: string;
  /** Session length in minutes, used for booking availability. */
  durationMinutes: number;
  /** Who can be in the photos. */
  people: string;
  setups: string;
  /** Number (or range) of edited photos, e.g. "5–8". */
  photos: string;
  features: string[];
  locationNote: string;
  /** Optional small chalk label, e.g. "Most loved". */
  badge?: string;
  /** The label shows through this day (YYYY-MM-DD, Miami), e.g. "New" for 30 days; none = always. */
  badgeEndsOn?: string | null;
  /** Optional short description (owner-editable). */
  description?: string;
  /** Inactive bundles are hidden from the public site (kept for history). */
  active?: boolean;
  /** Shown on the ad landing page and the bundles page (false = bookable by link only). */
  showOnLanding?: boolean;
  sortOrder?: number;
  /** Special offer (owner-editable). Active only while enabled and today <= endsOn. */
  offer?: BundleOffer | null;
  /** Twins/triplets option, owner-editable per bundle. One unit = one baby after the first. */
  extraBaby?: ExtraBabyAddon | null;
  /** Family bundles: each person over the included ones (babies counted), owner-editable like extraBaby. */
  extraPerson?: ExtraPersonAddon | null;
  /**
   * The Tiny Life at Home add-on (owner, Nov 28) on a newborn bundle: same visit, longer, more candid photos and a
   * tiny movie. Owner-editable like extraBaby; offers and codes never apply to it.
   */
  film?: FilmAddon | null;
  /** An extra look (owner, Dec 15): one more prop past the included ones, with more photos. Bundles with props only. */
  extraLook?: ExtraLookAddon | null;
}

export interface ExtraLookAddon {
  active: boolean;
  /** Dollars per extra look, added after the bundle's own price. */
  price: number;
  /** Edited photos each extra look adds. */
  extraPhotos: number;
}

export interface FilmAddon {
  active: boolean;
  /** Dollars, added after the bundle's own price. */
  price: number;
  extraMinutes: number;
  extraPhotos: number;
}

/** Owner-editable customer copy for one translated bundle. Prices and other booking facts stay on Bundle. */
export interface BundleTranslation {
  name: string;
  description?: string;
  badge?: string;
  offerLabel?: string;
  features: string[];
}

/** The owner API includes translation drafts; public catalog responses do not. */
export interface AdminBundle extends Bundle {
  spanish: BundleTranslation | null;
}

export interface ExtraBabyAddon {
  active: boolean;
  /** Dollars per baby after the first; never reduced by a bundle offer or discount code. */
  price: number;
  extraMinutes: number;
  extraPhotos: number;
  /** Maximum babies in one session (1 + the stored add-on quantity). */
  maxBabies: number;
}

export interface ExtraPersonAddon {
  active: boolean;
  /** Dollars per person over the bundle's included people; never reduced by a bundle offer or discount code. */
  price: number;
  /** The most extra people one booking can add (1–9). */
  maxExtra: number;
}

export interface BundleOffer {
  enabled: boolean;
  /** Offer price in dollars (may include cents). */
  price: number;
  label?: string | null;
  /** Last day of the offer, YYYY-MM-DD (studio time zone). */
  endsOn?: string | null;
}

/** A discount code as the owner manages it (internal note is admin-only). */
export interface DiscountCode {
  id: string;
  code: string;
  type: "percent" | "fixed";
  /** percent: 1-100; fixed: dollars (may include cents) */
  value: number;
  bundleIds: string[];
  active: boolean;
  expiresOn: string | null;
  maxUses: number | null;
  onePerEmail: boolean;
  internalNote: string | null;
  /** Campaign category ("Thanksgiving offer", the owner's own words…), owner-only. Null = none. */
  category: string | null;
  usesCount: number;
  /** Families whose request with it is still open: each holds a spot of a limited code (owner, Dec 25). */
  heldCount: number;
  createdAt: string;
}

export type CodeCheck = { ok: true; terms: CodeTerms; codeId: string } | { ok: false; reason: CodeProblem; message: string };

/** A limited code whose spots are all taken: the ad page says so (owner, Dec 25). */
export interface GoneCode {
  code: string;
  maxUses: number;
}

/** A family's code, typed on /book or from a link (owner, Dec 25): what it takes off, and the bundles it works on. */
export interface AppliedCode extends CodeTerms {
  bundleIds: string[];
  /** Its last day (YYYY-MM-DD), shown with the prices; null = no end date. */
  expiresOn: string | null;
  /** Only for the first N families (owner, Dec 25: "first 5 families"), shown with the prices; null = no limit. */
  maxUses: number | null;
}

/** Where providers get bundles + codes (Neon, or the built-in bundles without a database). */
export interface PricingAdapter {
  bundles(): Promise<Bundle[]>;
  validateCode(code: string, bundleId: string, email?: string): Promise<CodeCheck>;
  /** Reserve one use (atomic). Returns a release function for rollbacks. */
  claimCode?(codeId: string, email: string): Promise<{ usageId: string; release: () => Promise<void> }>;
}

export const CODE_MESSAGES = {
  notFound: "We couldn't find that code. Please check the spelling and try again.",
  inactive: "That code isn't active right now.",
  expired: "That code has expired.",
  notForBundle: "That code doesn't apply to this bundle.",
  maxed: "That code has reached its limit and can't be used anymore.",
  usedByEmail: "That code has already been used with this email address.",
};

/** Why a code can't be used (families read it from messages/*.json → bookingRequest.code.errors). */
export type CodeProblem = keyof typeof CODE_MESSAGES;
