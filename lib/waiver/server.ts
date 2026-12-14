import "server-only";
import { isLifestyle } from "@/config/backdrops";
import { site } from "@/config/site";
import { hasFilm } from "@/lib/booking/extra-babies";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { addonsFor, babiesFor, familyFor } from "@/lib/booking/addons";
import { asksFamily, type FamilyMember } from "@/lib/booking/family";
import { getCatalog } from "@/lib/pricing/server";
import { getDb, isDatabaseConfigured, isUndefinedTable } from "@/lib/db/client";
import { bookingConsents, bookings, galleries, photoWaivers, type Booking, type GalleryRow, type PhotoWaiver } from "@/lib/db/schema";
import { log } from "@/lib/log";
import { internalPortfolioYesEmail, waiverCopyEmail } from "@/lib/email";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { getSiteSettings } from "@/lib/settings/server";
import { waiverCopyUrl } from "@/lib/payments/link";
import { childNames, waiverFacts } from "./facts";
import { secondAskOf, type SecondAsk } from "./second-ask";
import { photosConsentOf, waiverKindOf, waiverSnapshot, waiverVersionFor, WAIVER_USES, type WaiverKind, type WaiverLanguage, type WaiverSnapshot, type WaiverUses } from "./text";
import type { ResignView, SignedWaiver, WaiverChild, WaiverContext, WaiverSummary } from "./types";
import { decodeSignature, type SignInput } from "./validation";

/**
 * Photo and video releases (/admin → Leads). Owner-only: routes check `isAdmin()` and parse input first. A signed
 * row is never edited or deleted here (the database refuses edits too: trigger in drizzle/0023_photo_waivers.sql).
 */

export class WaiverNotReadyError extends Error {
  constructor() {
    super("Run the photo waiver migration (drizzle/0023_photo_waivers.sql) in Neon first.");
  }
}
export class WaiverNotFoundError extends Error {}
export class WaiverInputError extends Error {}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  if (!isDatabaseConfigured()) throw new WaiverNotReadyError();
  try {
    return await fn();
  } catch (err) {
    if (isUndefinedTable(err)) throw new WaiverNotReadyError();
    throw err;
  }
}

const usesOf = (v: unknown): WaiverUses => Object.fromEntries(WAIVER_USES.map((k) => [k, Boolean((v as Record<string, unknown> | null)?.[k])])) as WaiverUses;

const summaryOf = (w: PhotoWaiver): WaiverSummary => ({
  id: w.id,
  status: w.status as WaiverSummary["status"],
  signedAt: w.signedAt.toISOString(),
  signerName: w.signerName,
  relationship: w.relationship as WaiverSummary["relationship"],
  uses: usesOf(w.uses),
  firstNameOk: w.firstNameOk,
  language: w.language as WaiverLanguage,
  revokedAt: w.revokedAt ? w.revokedAt.toISOString() : null,
  kind: waiverKindOf(w.version),
  version: w.version,
});

/**
 * Which release a booking gets (owner, Nov 11): the family one when its bundle includes the family (Our Family Story:
 * the same test as the booking form's "Who else is in the photos?"), else the baby one. A bundle that's gone from the
 * catalog falls back to whether the parent listed family members.
 */
export async function waiverKindFor(row: Pick<Booking, "id" | "packageId">): Promise<{ kind: WaiverKind; family: FamilyMember[] }> {
  const [bundles, family, addons] = await Promise.all([
    getCatalog().catch(() => []),
    familyFor([row.id]).then((m) => m.get(row.id) ?? []).catch(() => [] as FamilyMember[]),
    addonsFor([row.id]).then((m) => m.get(row.id) ?? []).catch(() => []),
  ]);
  const bundle = bundles.find((b) => b.id === row.packageId);
  // a tiny movie (owner, Nov 28): Tiny Life at Home, or its add-on on a newborn bundle, gets the release that asks about it
  if ((bundle && isLifestyle(bundle.features)) || hasFilm(addons)) return { kind: "lifestyle", family };
  return { kind: (bundle ? asksFamily(bundle) : family.length > 0) ? "family" : "baby", family };
}

async function bookingByReference(reference: string): Promise<Booking | null> {
  const [row] = await getDb().select().from(bookings).where(eq(bookings.bookingReference, reference)).limit(1);
  return row ?? null;
}

async function childrenOf(row: Booking): Promise<WaiverChild[]> {
  const babies = (await babiesFor([row.id])).get(row.id);
  return babies?.length ? babies.map((b) => ({ name: b.name?.trim() || null, age: b.age })) : [{ name: row.babyName?.trim() || null, age: row.babyAge }];
}

async function activeFor(bookingId: string): Promise<PhotoWaiver | null> {
  const [w] = await getDb().select().from(photoWaivers).where(and(eq(photoWaivers.bookingId, bookingId), eq(photoWaivers.status, "signed"))).limit(1);
  return w ?? null;
}

const contextOf = (row: Booking, children: WaiverChild[], active: PhotoWaiver | null, release: { kind: WaiverKind; family: FamilyMember[] }): WaiverContext => ({
  reference: row.bookingReference,
  status: row.status,
  parentName: row.parentName,
  children,
  sessionDate: row.sessionDate,
  locale: row.locale === "es" ? "es" : "en",
  signed: active ? summaryOf(active) : null,
  kind: release.kind,
  family: release.family,
});

/** What the signing screen shows about the booking (and whether a release is signed already). */
export async function waiverContext(reference: string): Promise<WaiverContext> {
  return guard(async () => {
    const row = await bookingByReference(reference);
    if (!row) throw new WaiverNotFoundError("That booking doesn't exist.");
    const [children, active, release] = await Promise.all([childrenOf(row), activeFor(row.id), waiverKindFor(row)]);
    return contextOf(row, children, active, release);
  });
}

/** The second ask (see secondAskOf): was this family asked again in their gallery, and what did they say? */
export async function secondAskFor(bookingId: string, g: Pick<GalleryRow, "picksSentAt" | "portfolioDeclinedAt">): Promise<SecondAsk | null> {
  if (!g.picksSentAt) return null;
  const rows = await getDb()
    .select({ status: photoWaivers.status, signedAt: photoWaivers.signedAt, uses: photoWaivers.uses })
    .from(photoWaivers)
    .where(and(eq(photoWaivers.bookingId, bookingId), ne(photoWaivers.status, "revoked")));
  return secondAskOf({ picksSentAt: g.picksSentAt, declinedAt: g.portfolioDeclinedAt, releases: rows.map((r) => ({ active: r.status === "signed", signedAt: r.signedAt, uses: usesOf(r.uses) })) });
}

/**
 * The link to sign at home (owner, Nov 29): open while the booking's active release is an older version than the one
 * it gets now, or while the second ask has no new signature (`askedAgain`, owner, Dec 13); else "signed". A cancelled
 * booking, or one with no active release (never signed, or taken back: "keep private" stays), never opens it.
 */
export function resignStateOf(status: Booking["status"], activeVersion: string | null, currentVersion: string, askedAgain = false): ResignView["state"] {
  if (status === "cancelled" || !activeVersion) return "invalid";
  return activeVersion === currentVersion && !askedAgain ? "signed" : "open";
}

/** The second ask without a new signature yet (a "No, thanks" can still change their mind on the same link). */
async function askedAgain(bookingId: string): Promise<boolean> {
  const [g] = await getDb().select().from(galleries).where(eq(galleries.bookingId, bookingId)).limit(1);
  const ask = g ? await secondAskFor(bookingId, g) : null;
  return ask?.answer === "waiting" || ask?.answer === "declined";
}

/** /waiver/sign: what the family's page shows (the signature on the link is checked by the route first). */
export async function resignView(reference: string): Promise<ResignView> {
  return guard(async () => {
    const row = await bookingByReference(reference);
    if (!row) return { state: "invalid" };
    const [children, active, release] = await Promise.all([childrenOf(row), activeFor(row.id), waiverKindFor(row)]);
    const state = resignStateOf(row.status, active?.version ?? null, waiverVersionFor(release.kind), await askedAgain(row.id));
    if (state === "invalid") return { state };
    if (state === "signed") return { state, locale: row.locale === "es" ? "es" : "en" };
    // no old release details (who signed, what they chose) on the family's page
    return { state, context: contextOf(row, children, null, release) };
  });
}

/**
 * Saves a signed release: the text is rebuilt here from the version + language (never taken from the browser) and
 * hashed; an earlier active release becomes "superseded"; the booking's "Photo use" follows the choices. One batch:
 * all of it is saved or none.
 */
export async function signWaiver(input: SignInput, userAgent: string | null): Promise<{ id: string; signedAt: string }> {
  return guard(async () => {
    const row = await bookingByReference(input.reference);
    if (!row) throw new WaiverNotFoundError("That booking doesn't exist.");
    if (row.status === "cancelled") throw new WaiverInputError("This booking was cancelled, so it can't get a photo release.");
    const signature = decodeSignature(input.signature);
    if (!signature) throw new WaiverInputError("Please sign again.");
    const [children, release] = await Promise.all([childrenOf(row), waiverKindFor(row)]);
    // the screen showed the release for this booking's bundle; if the bundle changed meanwhile, start again
    if (input.version !== waiverVersionFor(release.kind)) throw new WaiverInputError("This form was updated. Please close it and start again.");
    const snapshot = waiverSnapshot(input.language, waiverFacts({ parentName: row.parentName, children, sessionDate: row.sessionDate, kind: release.kind, family: release.family }, input.language), release.kind);
    const textSha256 = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
    const now = new Date();
    const photos = photosConsentOf(input.uses);
    const db = getDb();
    const [, inserted] = await db.batch([
      db.update(photoWaivers).set({ status: "superseded" }).where(and(eq(photoWaivers.bookingId, row.id), eq(photoWaivers.status, "signed"))),
      db
        .insert(photoWaivers)
        .values({
          bookingId: row.id,
          bookingReference: row.bookingReference,
          familyName: row.parentName,
          children,
          sessionDate: row.sessionDate,
          version: snapshot.version,
          language: input.language,
          textSnapshot: snapshot,
          textSha256,
          uses: input.uses,
          firstNameOk: snapshot.firstName ? input.firstNameOk : false,
          signerName: input.signerName.trim(),
          relationship: input.relationship,
          signaturePng: signature.base64,
          signedAt: now,
          userAgent: userAgent?.slice(0, 400) ?? null,
        })
        .returning({ id: photoWaivers.id, signedAt: photoWaivers.signedAt }),
      db
        .insert(bookingConsents)
        .values({ bookingId: row.id, photos, photosAt: now })
        .onConflictDoUpdate({ target: bookingConsents.bookingId, set: { photos, photosAt: now, updatedAt: now } }),
    ]);
    const saved = inserted[0];
    return { id: saved.id, signedAt: saved.signedAt.toISOString() };
  });
}

/** The latest release of each booking for Leads: the active one, else the most recent revoked one. Best effort. */
export async function waiversForBookings(bookingIds: string[]): Promise<Map<string, WaiverSummary>> {
  const out = new Map<string, WaiverSummary>();
  if (!bookingIds.length || !isDatabaseConfigured()) return out;
  try {
    const rows = await getDb()
      .select()
      .from(photoWaivers)
      .where(and(inArray(photoWaivers.bookingId, bookingIds), inArray(photoWaivers.status, ["signed", "revoked"])))
      .orderBy(desc(photoWaivers.signedAt));
    for (const w of rows) {
      const current = out.get(w.bookingId!);
      if (!current || (current.status !== "signed" && w.status === "signed")) out.set(w.bookingId!, summaryOf(w));
    }
  } catch (err) {
    if (!isUndefinedTable(err)) log.error("waiver", "Could not load photo releases", { error: err as Error });
  }
  return out;
}

/** A signed release with its text and signature ("See signed waiver"). */
export async function getSignedWaiver(id: string): Promise<SignedWaiver | null> {
  return guard(async () => {
    const [w] = await getDb().select().from(photoWaivers).where(eq(photoWaivers.id, id)).limit(1);
    if (!w) return null;
    return {
      ...summaryOf(w),
      reference: w.bookingReference,
      familyName: w.familyName,
      children: (w.children ?? []) as WaiverChild[],
      sessionDate: w.sessionDate,
      version: w.version,
      snapshot: w.textSnapshot as WaiverSnapshot,
      sha256: w.textSha256,
      signature: `data:image/png;base64,${w.signaturePng}`,
      revokeNote: w.revokeNote,
      bookingExists: w.bookingId !== null,
    };
  });
}

/**
 * The family changed their mind ("Keep their photos private" in Leads): the active release is marked revoked with
 * the date, and kept. Best effort: no table yet = nothing to revoke.
 */
export async function revokeWaiverForBooking(bookingId: string, note: string): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await getDb()
      .update(photoWaivers)
      .set({ status: "revoked", revokedAt: sql`now()`, revokeNote: note.slice(0, 300) })
      .where(and(eq(photoWaivers.bookingId, bookingId), eq(photoWaivers.status, "signed")));
  } catch (err) {
    if (!isUndefinedTable(err)) throw err;
  }
}

/**
 * The emails after a family signs, on the iPad or from their phone: their own copy, and when they said yes to the
 * portfolio, a note to the owner (owner, Dec 13). Best effort: an email problem never touches the signed record.
 */
export async function sendWaiverEmails(id: string): Promise<void> {
  try {
    const w = await getSignedWaiver(id);
    if (!w || w.status !== "signed") return;
    const row = await bookingByReference(w.reference);
    await Promise.all([row?.email ? sendCopy(w, row.email) : null, photosConsentOf(w.uses) ? tellOwner(w, row?.email) : null]);
  } catch (err) {
    log.error("waiver.copy", "Emails after signing not sent", { error: err as Error });
  }
}

/**
 * The parent's copy of the release, emailed the moment they sign (owner, Nov 11): the exact words they signed, their
 * choices, signature and time, in the language they signed in, to the booking's email.
 */
async function sendCopy(w: SignedWaiver, to: string): Promise<void> {
  try {
    const themeId = await getSiteSettings().then((s) => s.themeId).catch(() => "default");
    const mail = await waiverCopyEmail(
      {
        reference: w.reference,
        signerName: w.signerName,
        relationship: w.relationship,
        signedAt: w.signedAt,
        uses: w.uses,
        firstNameOk: w.firstNameOk,
        snapshot: w.snapshot,
        sha256: w.sha256,
        signaturePng: w.signature.replace(/^data:image\/png;base64,/, ""),
        copyUrl: waiverCopyUrl(w.id),
      },
      { themeId },
    );
    await sendEmail({ scope: "resend.waiver_copy", to, subject: mail.subject, html: mail.html, text: mail.text, attachments: mail.attachments, reference: w.reference, idempotencyKey: `waiver-copy-${w.id}` });
  } catch (err) {
    log.error("waiver.copy", "Signed copy email not sent", { error: err as Error, reference: w.reference });
  }
}

/** "They said yes to the portfolio" to the owner, with what they allow; answering it writes to the family. */
async function tellOwner(w: SignedWaiver, replyTo?: string): Promise<void> {
  try {
    const admin = `${site.url.replace(/\/$/, "")}/admin`;
    const mail = await internalPortfolioYesEmail({
      reference: w.reference,
      parentName: w.familyName,
      babyNames: childNames(w.children, "en"),
      kind: waiverKindOf(w.version),
      uses: w.uses,
      firstNameOk: w.firstNameOk,
      signedAt: new Date(w.signedAt),
      releaseUrl: `${admin}/waiver/signed/${w.id}`,
      leadUrl: `${admin}/leads?lead=${encodeURIComponent(w.reference)}`,
    });
    const cfg = emailConfig();
    await sendEmail({ scope: "resend.internal", from: cfg.internalFrom, to: cfg.notify, subject: mail.subject, html: mail.html, text: mail.text, replyTo, reference: w.reference, idempotencyKey: `waiver-yes-${w.id}` });
  } catch (err) {
    log.error("waiver.owner", "The owner's \"they said yes\" email not sent", { error: err as Error, reference: w.reference });
  }
}

/** The family signs from the link (owner, Nov 29): only while it's open; then exactly like the iPad (signWaiver). */
export async function signFromLink(input: SignInput, userAgent: string | null): Promise<{ id: string; signedAt: string } | { state: "signed" | "invalid" }> {
  const view = await resignView(input.reference);
  if (view.state !== "open") return { state: view.state };
  return signWaiver(input, userAgent);
}
