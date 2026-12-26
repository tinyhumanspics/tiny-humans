import "server-only";
import { and, asc, count, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { AdminBundle, Bundle } from "@/lib/pricing/types";
import { defaultLocale, type AppLocale } from "@/i18n/config";
import { builtInCatalog, isLiveSite } from "./catalog";
export { builtInCatalog };
import { bookingRules } from "@/config/booking";
import { getDb, isDatabaseConfigured, isUniqueViolation } from "@/lib/db/client";
import {
  bookingRequests,
  bookings,
  bundleAddons,
  bundleInclusionTranslations,
  bundleInclusions,
  bundleTranslations,
  bundlesTable,
  discountCodeBundles,
  discountCodes,
  discountCodeCategories,
  discountCodeUsage,
  dueDateReservations,
} from "@/lib/db/schema";
import { log } from "@/lib/log";
import { cleanCodeCategory } from "./code-categories";
import { BookingError } from "@/lib/booking/errors";
import { todayInZone } from "@/lib/booking/timezone";
import { durationLabel, offerPercent, percentOffCents, toCents } from "./engine";
import { IncompleteCatalogTranslationError, localizeCatalog } from "./localization";
import { lastGoodCatalog, rememberCatalog } from "./snapshot";
import { CODE_MESSAGES, type CodeCheck, type CodeProblem, type DiscountCode, type AppliedCode, type GoneCode, type PricingAdapter } from "./types";
import type { BundleInput, CodeInput, OfferForAllInput, QuickPricesInput } from "./validation";

export const CATALOG_TAG = "catalog";
/** Discount codes as families see them (codeForBook). */
export const CODES_TAG = "discount-codes";
const LOCATION = "We bring the studio to your home";

const missingTable = (err: unknown) => JSON.stringify(err ?? "").includes("42P01") || String((err as Error)?.message ?? "").includes("does not exist");


export class CatalogUnavailableError extends Error {}

/**
 * Every bundle (active + inactive), from Neon. The built-in bundles in
 * lib/pricing/dev-bundles.ts are used ONLY when no database is configured (local
 * development / tests). With a database, an error or an empty table throws:
 * production never shows hardcoded prices the server wouldn't honor.
 */
export async function getCatalog(): Promise<Bundle[]> {
  if (!isDatabaseConfigured()) return builtInCatalog();
  let rows: (typeof bundlesTable.$inferSelect)[];
  let inc: (typeof bundleInclusions.$inferSelect)[];
  let addons: (typeof bundleAddons.$inferSelect)[];
  try {
    const db = getDb();
    [rows, inc, addons] = await Promise.all([
      db.select().from(bundlesTable).orderBy(asc(bundlesTable.sortOrder), asc(bundlesTable.createdAt)),
      db.select().from(bundleInclusions).orderBy(asc(bundleInclusions.position)),
      db.select().from(bundleAddons).orderBy(asc(bundleAddons.sortOrder)),
    ]);
  } catch (err) {
    if (missingTable(err)) log.error("pricing.db", "Pricing/add-on tables not found. Run migrations 0005 and 0017 in Neon.");
    else log.error("pricing.db", "Could not load bundles", { error: err as Error });
    throw new CatalogUnavailableError("Bundles could not be loaded");
  }
  if (!rows.length) {
    log.error("pricing.db", "The bundles table is empty");
    throw new CatalogUnavailableError("No bundles in the database");
  }
  return rows.map((r) => {
    const extra = addons.find((a) => a.bundleId === r.id && a.kind === "extra_baby");
    const person = addons.find((a) => a.bundleId === r.id && a.kind === "extra_person");
    const film = addons.find((a) => a.bundleId === r.id && a.kind === "film");
    const look = addons.find((a) => a.bundleId === r.id && a.kind === "extra_look");
    return ({
    id: r.id,
    name: r.name,
    price: r.regularPriceCents / 100,
    duration: r.durationLabel || durationLabel(r.durationMinutes),
    durationMinutes: r.durationMinutes,
    people: "",
    setups: "",
    photos: r.photosLabel ?? "",
    features: inc.filter((i) => i.bundleId === r.id).map((i) => i.text),
    locationNote: LOCATION,
    badge: r.badge ?? undefined,
    badgeEndsOn: r.badgeEndsOn,
    description: r.description ?? undefined,
    active: r.active,
    showOnLanding: r.showOnLanding,
    sortOrder: r.sortOrder,
    offer: r.offerEnabled || r.offerPriceCents != null ? { enabled: r.offerEnabled, price: (r.offerPriceCents ?? 0) / 100, label: r.offerLabel, endsOn: r.offerEndsOn } : null,
    extraBaby: extra ? { active: extra.active, price: extra.unitPriceCents / 100, extraMinutes: extra.extraMinutes, extraPhotos: extra.extraPhotos, maxBabies: extra.maxQuantity + 1 } : null,
    extraPerson: person ? { active: person.active, price: person.unitPriceCents / 100, maxExtra: person.maxQuantity } : null,
    film: film ? { active: film.active, price: film.unitPriceCents / 100, extraMinutes: film.extraMinutes, extraPhotos: film.extraPhotos } : null,
    extraLook: look ? { active: look.active, price: look.unitPriceCents / 100, extraPhotos: look.extraPhotos } : null,
  });
  });
}

/** Owner-only catalog: the live English bundle plus its editable Spanish draft, if one has been saved. */
export async function getAdminCatalog(): Promise<AdminBundle[]> {
  const catalog = await getCatalog();
  if (!isDatabaseConfigured()) return catalog.map((bundle) => ({ ...bundle, spanish: null }));
  try {
    const db = getDb();
    const [translations, inclusions] = await Promise.all([
      db.select().from(bundleTranslations).where(eq(bundleTranslations.locale, "es")),
      db
        .select()
        .from(bundleInclusionTranslations)
        .where(eq(bundleInclusionTranslations.locale, "es"))
        .orderBy(asc(bundleInclusionTranslations.position)),
    ]);
    return catalog.map((bundle) => {
      const translated = translations.find((row) => row.bundleId === bundle.id);
      if (!translated) return { ...bundle, spanish: null };
      return {
        ...bundle,
        spanish: {
          name: translated.name,
          description: translated.description ?? undefined,
          badge: translated.badge ?? undefined,
          offerLabel: translated.offerLabel ?? undefined,
          features: inclusions.filter((row) => row.bundleId === bundle.id).map((row) => row.text),
        },
      };
    });
  } catch (err) {
    if (missingTable(err)) log.error("pricing.db", "Bundle translation tables not found. Run migration 0019 in Neon.");
    else log.error("pricing.db", "Could not load bundle translations", { error: err as Error });
    throw new CatalogUnavailableError("Bundle translations could not be loaded");
  }
}

async function translateCatalog(catalog: Bundle[], locale: AppLocale): Promise<Bundle[]> {
  if (locale === defaultLocale) return catalog;
  if (!isDatabaseConfigured()) throw new IncompleteCatalogTranslationError("catalog");
  try {
    const db = getDb();
    const [translations, inclusions] = await Promise.all([
      db.select().from(bundleTranslations).where(eq(bundleTranslations.locale, locale)),
      db
        .select()
        .from(bundleInclusionTranslations)
        .where(eq(bundleInclusionTranslations.locale, locale))
        .orderBy(asc(bundleInclusionTranslations.position)),
    ]);
    return localizeCatalog(
      catalog,
      locale,
      translations.map((translation) => {
        const translatedInclusions = inclusions.filter((row) => row.bundleId === translation.bundleId);
        return {
          bundleId: translation.bundleId,
          name: translation.name,
          description: translation.description ?? undefined,
          badge: translation.badge ?? undefined,
          offerLabel: translation.offerLabel ?? undefined,
          features: translatedInclusions.map((row) => ({ position: row.position, text: row.text })),
        };
      }),
    );
  } catch (err) {
    if (err instanceof IncompleteCatalogTranslationError) throw err;
    if (missingTable(err)) log.error("pricing.db", "Bundle translation tables not found. Run migration 0019 in Neon.");
    else log.error("pricing.db", "Could not load the localized bundle catalog", { error: err as Error });
    throw new CatalogUnavailableError("Localized bundles could not be loaded");
  }
}

/**
 * What the public site shows.
 * - live: from Neon (cached; refreshed when the owner saves, and every 5 minutes)
 * - snapshot: Neon is unreachable, so the last good copy (memory / Blob) is shown — the prices the owner last published
 * - builtin: no database configured (local development / tests only)
 * With a database and no good copy, this throws on purpose: pages are statically regenerated (ISR), so Next keeps
 * serving the last good page, and a build fails instead of deploying wrong prices (the previous deployment stays live).
 * It never falls back to the hardcoded bundles in production.
 */
export type CatalogStatus = "live" | "snapshot" | "builtin" | "unavailable";
export interface PublicCatalog {
  bundles: Bundle[];
  status: CatalogStatus;
}

const activeOnly = (list: Bundle[]) => list.filter((b) => b.active !== false);

export async function getPublicCatalog(locale: AppLocale = defaultLocale): Promise<PublicCatalog> {
  if (!isDatabaseConfigured()) {
    if (locale !== defaultLocale) throw new IncompleteCatalogTranslationError("catalog");
    if (isLiveSite()) {
      // never built-in prices on the live site: pages still load and booking shows as paused
      log.error("pricing.catalog", "DATABASE_URL is missing on the live site: booking is shown as paused");
      return { bundles: [], status: "unavailable" };
    }
    return { bundles: activeOnly(builtInCatalog()), status: "builtin" };
  }
  try {
    const { unstable_cache } = await import("next/cache");
    const bundles = await unstable_cache(
      async () => {
        const list = await translateCatalog(activeOnly(await getCatalog()), locale);
        await rememberCatalog(list, locale);
        return list;
      },
      locale === defaultLocale ? ["public-catalog-v4"] : ["public-catalog-v4", locale],
      { tags: [CATALOG_TAG], revalidate: 300 },
    )();
    return { bundles, status: "live" };
  } catch (err) {
    // Complete Spanish copy is a publication gate, not an outage: do not hide a missing draft behind an old snapshot.
    if (err instanceof IncompleteCatalogTranslationError) throw err;
    const copy = await lastGoodCatalog(locale);
    if (copy) {
      log.error("pricing.catalog", "Live bundles unavailable: showing the last good copy", { error: err as Error });
      return { bundles: copy, status: "snapshot" };
    }
    log.error("pricing.catalog", "Live bundles unavailable and no saved copy: keeping the last good page", { error: err as Error });
    throw err;
  }
}

/** After the owner changes bundles: store the new public list as the last good copy. */
export async function refreshCatalogSnapshot(): Promise<void> {
  try {
    await rememberCatalog(activeOnly(await getCatalog()));
  } catch {
    /* logged in getCatalog */
  }
}

const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "bundle";

export async function saveBundle(input: BundleInput): Promise<string> {
  const db = getDb();
  const id = input.id || `${slug(input.name)}-${Math.random().toString(36).slice(2, 6)}`;
  const offer = input.offer;
  const values = {
    id,
    name: input.name,
    description: input.description || null,
    regularPriceCents: toCents(input.price),
    durationMinutes: input.durationMinutes,
    durationLabel: durationLabel(input.durationMinutes),
    photosLabel: input.photos || null,
    badge: input.badge || null,
    badgeEndsOn: (input.badge && input.badgeEndsOn) || null,
    active: input.active,
    showOnLanding: input.showOnLanding ?? true,
    sortOrder: input.sortOrder ?? 0,
    offerEnabled: Boolean(offer?.enabled),
    offerPriceCents: offer && offer.price > 0 && toCents(offer.price) < toCents(input.price) ? toCents(offer.price) : null,
    offerLabel: offer?.label || null,
    offerEndsOn: offer?.endsOn || null,
    updatedAt: new Date(),
  };
  const { id: _omit, ...update } = values;
  void _omit;
  const extraBaby = input.extraBaby;
  // family bundles only: the per-person charge over the included people (no extra time or photos)
  const extraPerson = input.extraPerson;
  const spanish = input.spanish;
  await db.batch([
    db.insert(bundlesTable).values(values).onConflictDoUpdate({ target: bundlesTable.id, set: update }),
    db.delete(bundleInclusions).where(eq(bundleInclusions.bundleId, id)),
    ...(input.features.length ? [db.insert(bundleInclusions).values(input.features.map((text, position) => ({ bundleId: id, position, text })))] : []),
    db
      .insert(bundleAddons)
      .values({ bundleId: id, kind: "extra_baby", name: "Extra baby", active: extraBaby.active, unitPriceCents: toCents(extraBaby.price), extraMinutes: extraBaby.extraMinutes, extraPhotos: extraBaby.extraPhotos, maxQuantity: extraBaby.maxBabies - 1, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [bundleAddons.bundleId, bundleAddons.kind], set: { active: extraBaby.active, unitPriceCents: toCents(extraBaby.price), extraMinutes: extraBaby.extraMinutes, extraPhotos: extraBaby.extraPhotos, maxQuantity: extraBaby.maxBabies - 1, updatedAt: new Date() } }),
    db
      .delete(bundleInclusionTranslations)
      .where(and(eq(bundleInclusionTranslations.bundleId, id), eq(bundleInclusionTranslations.locale, "es"))),
    ...(spanish
      ? [
          db
            .insert(bundleTranslations)
            .values({
              bundleId: id,
              locale: "es",
              name: spanish.name,
              description: spanish.description || null,
              badge: spanish.badge || null,
              offerLabel: spanish.offerLabel || null,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [bundleTranslations.bundleId, bundleTranslations.locale],
              set: {
                name: spanish.name,
                description: spanish.description || null,
                badge: spanish.badge || null,
                offerLabel: spanish.offerLabel || null,
                updatedAt: new Date(),
              },
            }),
          ...(spanish.features.length
            ? [
                db.insert(bundleInclusionTranslations).values(
                  spanish.features.map((text, position) => ({ bundleId: id, locale: "es", position, text, updatedAt: new Date() })),
                ),
              ]
            : []),
        ]
      : [db.delete(bundleTranslations).where(and(eq(bundleTranslations.bundleId, id), eq(bundleTranslations.locale, "es")))]),
  ] as never);
  // Separate from the batch: a database where migration 0025 hasn't widened bundle_addons_kind_check refuses this row,
  // and that must never stop the bundle itself from saving.
  if (extraPerson) {
    await db
      .insert(bundleAddons)
      .values({ bundleId: id, kind: "extra_person", name: "Extra family member", active: extraPerson.active, unitPriceCents: toCents(extraPerson.price), extraMinutes: 0, extraPhotos: 0, maxQuantity: extraPerson.maxExtra, sortOrder: 1, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [bundleAddons.bundleId, bundleAddons.kind], set: { active: extraPerson.active, unitPriceCents: toCents(extraPerson.price), maxQuantity: extraPerson.maxExtra, updatedAt: new Date() } })
      .catch((err) => log.error("pricing.db", "Extra family member charge not saved (run migration 0025)", { bundleId: id, error: err as Error }));
  }
  // the Tiny Life add-on (owner, Nov 28): its own row, like the extra-person one (migration 0051 allows the kind)
  if (input.film) {
    const f = input.film;
    await db
      .insert(bundleAddons)
      .values({ bundleId: id, kind: "film", name: "Tiny Life at Home moments", active: f.active, unitPriceCents: toCents(f.price), extraMinutes: f.extraMinutes, extraPhotos: f.extraPhotos, maxQuantity: 1, sortOrder: 2, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [bundleAddons.bundleId, bundleAddons.kind], set: { active: f.active, unitPriceCents: toCents(f.price), extraMinutes: f.extraMinutes, extraPhotos: f.extraPhotos, updatedAt: new Date() } })
      .catch((err) => log.error("pricing.db", "Tiny Life add-on not saved (run migration 0051)", { bundleId: id, error: err as Error }));
  }
  // extra looks (owner, Dec 15): bundles with props only; migration 0064 allows the kind
  if (input.extraLook) {
    const x = input.extraLook;
    await db
      .insert(bundleAddons)
      .values({ bundleId: id, kind: "extra_look", name: "Extra look", active: x.active, unitPriceCents: toCents(x.price), extraMinutes: 0, extraPhotos: x.extraPhotos, maxQuantity: 2, sortOrder: 3, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [bundleAddons.bundleId, bundleAddons.kind], set: { active: x.active, unitPriceCents: toCents(x.price), extraPhotos: x.extraPhotos, updatedAt: new Date() } })
      .catch((err) => log.error("pricing.db", "Extra look price not saved (run migration 0064)", { bundleId: id, error: err as Error }));
  }
  return id;
}

/**
 * A running offer after the regular price changes: a whole-percent offer stays that percent of the new price (the
 * Christmas 10% stays 10%); a fixed offer price stays, unless it's no longer below the regular price (then it's off).
 */
export function offerAfterPriceChange(oldRegularCents: number, offerCents: number | null, newRegularCents: number): number | null {
  if (offerCents == null) return null;
  const percent = offerPercent(oldRegularCents, offerCents);
  const next = percent ? percentOffCents(newRegularCents, percent) : offerCents;
  return next > 0 && next < newRegularCents ? next : null;
}

/**
 * "Quick changes" (owner, Nov 28): several bundles' regular price, session length and photo count in one save, all or
 * nothing. Their running offers follow the new prices (offerAfterPriceChange); everything else stays as it was.
 * Returns how many bundles changed.
 */
export async function saveQuickPrices(rows: QuickPricesInput): Promise<number> {
  const db = getDb();
  const current = await db.select().from(bundlesTable).where(inArray(bundlesTable.id, rows.map((r) => r.id)));
  const now = new Date();
  const updates = rows.flatMap((r) => {
    const b = current.find((x) => x.id === r.id);
    if (!b) return [];
    const regularPriceCents = toCents(r.price);
    const offerPriceCents = offerAfterPriceChange(b.regularPriceCents, b.offerPriceCents, regularPriceCents);
    return [
      db
        .update(bundlesTable)
        .set({
          regularPriceCents,
          durationMinutes: r.durationMinutes,
          durationLabel: durationLabel(r.durationMinutes),
          photosLabel: r.photos?.trim() || null,
          offerPriceCents,
          offerEnabled: b.offerEnabled && offerPriceCents != null,
          updatedAt: now,
        })
        .where(eq(bundlesTable.id, r.id)),
    ];
  });
  if (!updates.length) return 0;
  await db.batch(updates as never);
  return updates.length;
}

/**
 * The same "% off" offer on every active bundle (owner, Nov 10): it replaces each bundle's own offer, and each price is
 * worked out from that bundle's regular price. Bundles with Spanish copy get the Spanish label too (a Spanish copy
 * without it would hide the Spanish site). One batch, so every bundle changes together or none does.
 * Returns how many bundles now carry the offer.
 */
export async function applyOfferToAll(input: OfferForAllInput & { labelEs: string | null }): Promise<number> {
  const db = getDb();
  // an offer must stay above $0, so a free bundle can't carry one
  const bundles = (await getCatalog()).filter((b) => b.active !== false && toCents(b.price) >= 100);
  if (!bundles.length) return 0;
  const now = new Date();
  const label = input.label || null;
  await db.batch([
    ...bundles.map((b) =>
      db
        .update(bundlesTable)
        .set({ offerEnabled: true, offerPriceCents: percentOffCents(toCents(b.price), input.percent), offerLabel: label, offerEndsOn: input.endsOn, updatedAt: now })
        .where(eq(bundlesTable.id, b.id)),
    ),
    ...bundles.map((b) =>
      db
        .update(bundleTranslations)
        .set({ offerLabel: label ? input.labelEs : null, updatedAt: now })
        .where(and(eq(bundleTranslations.bundleId, b.id), eq(bundleTranslations.locale, "es"))),
    ),
  ] as never);
  return bundles.length;
}

/** Switches the special offer off on every bundle: regular prices come back at once (each bundle keeps its old offer to switch on again). */
export async function endOffersForAll(): Promise<void> {
  await getDb().update(bundlesTable).set({ offerEnabled: false, updatedAt: new Date() }).where(eq(bundlesTable.offerEnabled, true));
}

export class BundleInUseError extends Error {}

/** Permanent delete only when no booking has ever used the bundle (otherwise deactivate). */
export async function deleteBundle(id: string): Promise<void> {
  const db = getDb();
  const [{ n }] = await db.select({ n: count() }).from(bookings).where(eq(bookings.packageId, id));
  if (Number(n) > 0) throw new BundleInUseError(`This bundle has ${n} booking${Number(n) === 1 ? "" : "s"} in its history, so it can't be deleted. Turn it off (inactive) instead.`);
  await db.delete(bundlesTable).where(eq(bundlesTable.id, id));
}

/* ---------------- discount codes ---------------- */

/** Each code's category by code id (best effort: none before migration 0028). */
async function codeCategories(): Promise<Map<string, string>> {
  try {
    const rows = await getDb().select().from(discountCodeCategories);
    return new Map(rows.map((r) => [r.codeId, r.category]));
  } catch (err) {
    if (!missingTable(err)) log.error("admin.pricing", "Code categories not loaded", { error: err as Error });
    return new Map();
  }
}

/** Leads: the current category of each code used (upper-case code → category). Best effort, never throws. */
export async function categoriesForCodes(codes: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(codes.map((c) => c.trim().toUpperCase()).filter(Boolean))];
  if (!wanted.length || !isDatabaseConfigured()) return new Map();
  try {
    const rows = await getDb()
      .select({ code: discountCodes.code, category: discountCodeCategories.category })
      .from(discountCodeCategories)
      .innerJoin(discountCodes, eq(discountCodes.id, discountCodeCategories.codeId))
      .where(inArray(discountCodes.code, wanted));
    return new Map(rows.map((r) => [r.code, r.category]));
  } catch (err) {
    if (!missingTable(err)) log.error("leads", "Code categories not loaded", { error: err as Error });
    return new Map();
  }
}

export async function listCodes(): Promise<DiscountCode[]> {
  if (!isDatabaseConfigured()) return [];
  const db = getDb();
  const [rows, links, categories, held] = await Promise.all([db.select().from(discountCodes).orderBy(asc(discountCodes.createdAt)), db.select().from(discountCodeBundles), codeCategories(), heldSpots()]);
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    type: r.discountType as "percent" | "fixed",
    value: r.discountType === "fixed" ? r.discountValue / 100 : r.discountValue,
    bundleIds: links.filter((l) => l.codeId === r.id).map((l) => l.bundleId),
    active: r.active,
    expiresOn: r.expiresOn,
    maxUses: r.maxUses,
    onePerEmail: r.onePerEmail,
    internalNote: r.internalNote,
    category: categories.get(r.id) ?? null,
    usesCount: r.usesCount,
    heldCount: held.get(r.code) ?? 0,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function saveCode(input: CodeInput): Promise<string> {
  const db = getDb();
  const values = {
    code: input.code.trim().toUpperCase(),
    discountType: input.type,
    discountValue: input.type === "fixed" ? toCents(input.value) : Math.round(input.value),
    active: input.active,
    expiresOn: input.expiresOn || null,
    maxUses: input.maxUses ?? null,
    onePerEmail: input.onePerEmail,
    internalNote: input.internalNote || null,
    updatedAt: new Date(),
  };
  let id = input.id;
  try {
    if (id) await db.update(discountCodes).set(values).where(eq(discountCodes.id, id));
    else [{ id }] = await db.insert(discountCodes).values(values).returning({ id: discountCodes.id });
  } catch (err) {
    if (isUniqueViolation(err)) throw new BookingError("invalid_request", "A code with that name already exists.");
    throw err;
  }
  await db.batch([db.delete(discountCodeBundles).where(eq(discountCodeBundles.codeId, id!)), db.insert(discountCodeBundles).values(input.bundleIds.map((bundleId) => ({ codeId: id!, bundleId })))] as never);
  await saveCodeCategory(id!, input.category);
  return id!;
}

/** The code's category (none = removed). Its own table: the code itself is already saved when this runs. */
async function saveCodeCategory(codeId: string, raw: string | null | undefined): Promise<void> {
  const category = cleanCodeCategory(raw);
  const db = getDb();
  try {
    if (!category) await db.delete(discountCodeCategories).where(eq(discountCodeCategories.codeId, codeId));
    else await db.insert(discountCodeCategories).values({ codeId, category, updatedAt: new Date() }).onConflictDoUpdate({ target: discountCodeCategories.codeId, set: { category, updatedAt: new Date() } });
  } catch (err) {
    if (!missingTable(err)) throw err;
    if (category) throw new BookingError("invalid_request", "The code was saved, but not its category: run drizzle/0028_code_categories.sql in Neon first.");
  }
}

/** Removes the code. Bookings keep their own copy of the code and amount, so history is untouched. */
export async function deleteCode(id: string): Promise<void> {
  await getDb().delete(discountCodes).where(eq(discountCodes.id, id));
}

const refused = (reason: CodeProblem) => ({ ok: false as const, reason, message: CODE_MESSAGES[reason] });

/** Families see a saved code, or a spot just taken, at once. */
export async function refreshCodes(): Promise<void> {
  const { revalidateTag } = await import("next/cache");
  try {
    revalidateTag(CODES_TAG, { expire: 0 });
  } catch {
    /* outside a request */
  }
}

/**
 * Families holding a spot of a code that isn't counted as used yet (owner, Dec 25: "only for the first 5 families"):
 * their request waits for the owner, or their due-date deposit isn't paid yet. So a 6th family is never promised it;
 * declining the request gives the spot back. `except`: a family asking again doesn't count against itself.
 */
async function heldSpots(except = ""): Promise<Map<string, number>> {
  const code = sql<string>`${bookingRequests.pricing}->>'discountCode'`;
  const rows = await getDb()
    .select({ code, n: sql<number>`count(distinct lower(${bookingRequests.email}))::int` })
    .from(bookingRequests)
    .leftJoin(dueDateReservations, eq(dueDateReservations.id, bookingRequests.dueId))
    .where(
      and(
        sql`${code} is not null`,
        sql`lower(${bookingRequests.email}) <> ${except.trim().toLowerCase()}`,
        or(
          // (a day asked for from a reservation's own link: that family's code is already counted)
          and(eq(bookingRequests.status, "new"), or(isNull(bookingRequests.dueId), eq(bookingRequests.type, "due_date"))),
          and(eq(bookingRequests.status, "confirmed"), eq(bookingRequests.type, "due_date"), eq(dueDateReservations.status, "pending")),
        ),
      ),
    )
    .groupBy(code);
  return new Map(rows.map((r) => [r.code, r.n]));
}

/**
 * A code as saved, with the bundles it works on and the spots taken. `sender`: who asks for it ("" = not known yet);
 * null when the owner confirms a request, which already holds its own spot.
 */
async function readCode(code: string, sender: string | null) {
  const db = getDb();
  const [row] = await db.select().from(discountCodes).where(eq(discountCodes.code, code)).limit(1);
  if (!row) return null;
  const links = await db.select({ bundleId: discountCodeBundles.bundleId }).from(discountCodeBundles).where(eq(discountCodeBundles.codeId, row.id));
  const { id, active, expiresOn, maxUses, onePerEmail } = row;
  const taken = row.usesCount + (maxUses != null && sender !== null ? ((await heldSpots(sender)).get(code) ?? 0) : 0);
  return { id, active, expiresOn, maxUses, taken, onePerEmail, terms: { code: row.code, type: row.discountType as "percent" | "fixed", value: row.discountValue }, bundleIds: links.map((l) => l.bundleId) };
}

/** A code on its own (owner, Dec 25: before a bundle or an email is known): on, not expired on `day` and not used up. */
async function findCode(raw: string, day: string, read: (code: string) => ReturnType<typeof readCode>) {
  const code = raw.trim().toUpperCase();
  if (!isDatabaseConfigured() || !/^[A-Z0-9_-]{3,24}$/.test(code)) return refused("notFound");
  const row = await read(code);
  if (!row) return refused("notFound");
  if (!row.active) return refused("inactive");
  if (row.expiresOn && day > row.expiresOn) return refused("expired");
  if (row.maxUses != null && row.taken >= row.maxUses) return { ...refused("maxed"), gone: { code, maxUses: row.maxUses } };
  return { ok: true as const, row };
}

/**
 * What a family's code takes off, and on which bundles, for the prices they see. Checked again when they send. Kept for
 * 5 minutes like the bundles, so an ad's visitors don't each wake the database; saving a code refreshes it at once.
 */
export async function codeForBook(raw: string): Promise<{ ok: true; code: AppliedCode } | { ok: false; reason: CodeProblem; gone?: GoneCode }> {
  const { unstable_cache } = await import("next/cache");
  const found = await findCode(raw, todayInZone(bookingRules.timeZone), (code) => unstable_cache(() => readCode(code, ""), ["discount-code", code], { tags: [CODES_TAG], revalidate: 300 })());
  if (!found.ok) return { ok: false, reason: found.reason, gone: "gone" in found ? found.gone : undefined };
  const { terms, bundleIds, expiresOn, maxUses } = found.row;
  return { ok: true, code: { ...terms, bundleIds, expiresOn, maxUses } };
}

/**
 * Server-side code check (never trusts the browser). `day`: the day it has to be good on (a request's own day, when the
 * owner confirms it after the code's last day); today by default.
 */
export async function validateCode(raw: string, bundleId: string, email?: string, day?: string): Promise<CodeCheck> {
  const found = await findCode(raw, day ?? todayInZone(bookingRules.timeZone), (code) => readCode(code, day ? null : (email ?? "")));
  if (!found.ok) return { ok: false, reason: found.reason, message: found.message };
  if (!found.row.bundleIds.includes(bundleId)) return refused("notForBundle");
  if (found.row.onePerEmail && email) {
    const [used] = await getDb().select({ id: discountCodeUsage.id }).from(discountCodeUsage).where(and(eq(discountCodeUsage.codeId, found.row.id), eq(discountCodeUsage.emailKey, email.trim().toLowerCase()))).limit(1);
    if (used) return refused("usedByEmail");
  }
  return { ok: true, codeId: found.row.id, terms: found.row.terms };
}

/**
 * Reserve one use atomically: the uses counter only increments while under the
 * limit (so simultaneous bookings can't exceed it), and the usage row's unique
 * index enforces one-per-email. Returns a release function for rollbacks.
 */
export async function claimCode(codeId: string, email: string): Promise<{ usageId: string; release: () => Promise<void> }> {
  const db = getDb();
  const [claimed] = await db
    .update(discountCodes)
    .set({ usesCount: sql`${discountCodes.usesCount} + 1` })
    .where(and(eq(discountCodes.id, codeId), eq(discountCodes.active, true), or(isNull(discountCodes.maxUses), lt(discountCodes.usesCount, discountCodes.maxUses))))
    .returning({ onePerEmail: discountCodes.onePerEmail });
  if (!claimed) throw new BookingError("invalid_request", CODE_MESSAGES.maxed, "code");
  const undoCount = () => db.update(discountCodes).set({ usesCount: sql`greatest(${discountCodes.usesCount} - 1, 0)` }).where(eq(discountCodes.id, codeId));
  try {
    const [u] = await db
      .insert(discountCodeUsage)
      .values({ codeId, email: email.trim(), emailKey: claimed.onePerEmail ? email.trim().toLowerCase() : null })
      .returning({ id: discountCodeUsage.id });
    return {
      usageId: u.id,
      release: async () => {
        await db.delete(discountCodeUsage).where(eq(discountCodeUsage.id, u.id)).catch(() => undefined);
        await undoCount().catch(() => undefined);
      },
    };
  } catch (err) {
    await undoCount().catch(() => undefined);
    if (isUniqueViolation(err)) throw new BookingError("invalid_request", CODE_MESSAGES.usedByEmail, "code");
    throw err;
  }
}

/** Gives back the code use of a booking that never happened (its deposit wasn't paid). */
export async function releaseCodeUsage(bookingId: string): Promise<void> {
  const db = getDb();
  const freed = await db.delete(discountCodeUsage).where(eq(discountCodeUsage.bookingId, bookingId)).returning({ codeId: discountCodeUsage.codeId });
  for (const u of freed) await db.update(discountCodes).set({ usesCount: sql`greatest(${discountCodes.usesCount} - 1, 0)` }).where(eq(discountCodes.id, u.codeId));
}

export async function attachUsage(usageId: string, bookingId: string) {
  await getDb().update(discountCodeUsage).set({ bookingId }).where(eq(discountCodeUsage.id, usageId)).catch(() => undefined);
}

/** Pricing for the server-side providers. */
export const serverPricing: PricingAdapter = {
  bundles: getCatalog,
  validateCode: (code, bundleId, email) => validateCode(code, bundleId, email),
  claimCode: (codeId, email) => claimCode(codeId, email),
};
