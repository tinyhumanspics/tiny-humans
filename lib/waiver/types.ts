import type { FamilyMember } from "@/lib/booking/family";
import type { WaiverKind, WaiverLanguage, WaiverSnapshot, WaiverUses } from "./text";

/** /admin → Leads → photo and video release: what the pages and API routes exchange. */

export interface WaiverChild {
  name: string | null;
  age: string;
}

/** The latest release of a booking, for Leads (no signature image, no text). */
export interface WaiverSummary {
  id: string;
  status: "signed" | "superseded" | "revoked";
  signedAt: string;
  signerName: string;
  relationship: "parent" | "guardian";
  uses: WaiverUses;
  firstNameOk: boolean;
  language: WaiverLanguage;
  revokedAt: string | null;
  /** Which release was signed: the baby one, or the family one (Our Family Story). */
  kind: WaiverKind;
  /** The release's version as signed ("Photo and video release v3 (draft, Nov 2026)"). */
  version: string;
}

/** What the signing screen needs to know about the booking. */
export interface WaiverContext {
  reference: string;
  status: "pending" | "confirmed" | "rescheduled" | "cancelled";
  parentName: string;
  children: WaiverChild[];
  sessionDate: string;
  /** The language they booked in (the screen starts in it). */
  locale: WaiverLanguage;
  /** The active release, if one was signed already ("Sign again" replaces it). */
  signed: WaiverSummary | null;
  /** The release this booking gets: "family" for bundles that include the family (Our Family Story). */
  kind: WaiverKind;
  /** Family release: who else the parent listed when booking (parent data: never to analytics). */
  family: FamilyMember[];
}

/**
 * The re-sign link's page (owner, Nov 29): the form, "you already signed the new release", or not valid
 * (bad signature, cancelled booking, no active release).
 */
export type ResignView = { state: "open"; context: WaiverContext } | { state: "signed"; locale: WaiverLanguage } | { state: "invalid" };

/** A signed release as the owners see it ("See signed waiver"). */
export interface SignedWaiver extends WaiverSummary {
  reference: string;
  familyName: string;
  children: WaiverChild[];
  sessionDate: string | null;
  snapshot: WaiverSnapshot;
  sha256: string;
  /** data:image/png;base64,… */
  signature: string;
  revokeNote: string | null;
  /** False once the lead was deleted (the release is kept as the business's record). */
  bookingExists: boolean;
}
