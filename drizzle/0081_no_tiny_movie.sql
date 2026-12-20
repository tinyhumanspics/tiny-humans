-- Owner, Dec 20: no more tiny movie. Tiny Life at Home keeps candid photos, without the movie, and takes Our Family
-- Story's price ($499) and photo count (20); Our Family Story takes Tiny Life's ($549, 30 photos) and is the biggest
-- bundle (the bundles list cheapest first, lib/pricing/engine.ts). A running offer keeps its percent off on the new price. The candid photos add-on on
-- the other bundles goes from $199 to $130, the same +10 photos and +45 minutes, no movie. Each step runs only on the
-- prices the owner had set, so a price he changed in /admin -> Pricing since stays his. Bookings already made keep their
-- price and their movie. Safe twice.
-- destructive-ok: deletes only Tiny Life at Home's "A 30–60 second tiny movie" line (English and Spanish); no table or column.
UPDATE "bundles" AS t SET
  "regular_price_cents" = s."regular_price_cents",
  "offer_price_cents" = CASE WHEN t."offer_price_cents" IS NULL THEN NULL
    ELSE round(s."regular_price_cents" * t."offer_price_cents"::numeric / t."regular_price_cents")::int END,
  "sort_order" = s."sort_order",
  "updated_at" = now()
FROM "bundles" AS s
WHERE ((t."id" = 'tiny-life-at-home' AND s."id" = 'forever-little') OR (t."id" = 'forever-little' AND s."id" = 'tiny-life-at-home'))
  AND (SELECT b."regular_price_cents" FROM "bundles" AS b WHERE b."id" = 'tiny-life-at-home') = 54900
  AND (SELECT b."regular_price_cents" FROM "bundles" AS b WHERE b."id" = 'forever-little') = 49900;
--> statement-breakpoint
DELETE FROM "bundle_inclusion_translations" AS t
USING "bundle_inclusions" AS i
WHERE i."bundle_id" = 'tiny-life-at-home' AND t."bundle_id" = i."bundle_id" AND t."position" = i."position"
  AND i."text" ~* '\mmovie\M';
--> statement-breakpoint
DELETE FROM "bundle_inclusions" WHERE "bundle_id" = 'tiny-life-at-home' AND "text" ~* '\mmovie\M';
--> statement-breakpoint
UPDATE "bundle_addons" SET "unit_price_cents" = 13000, "name" = 'Candid photos', "updated_at" = now()
WHERE "kind" = 'film' AND "unit_price_cents" = 19900;
--> statement-breakpoint
UPDATE "bundles" SET "photos_label" = CASE "id" WHEN 'tiny-life-at-home' THEN '20' ELSE '30' END, "updated_at" = now()
WHERE "id" IN ('tiny-life-at-home', 'forever-little')
  AND (SELECT btrim(b."photos_label") FROM "bundles" AS b WHERE b."id" = 'tiny-life-at-home') = '30'
  AND (SELECT btrim(b."photos_label") FROM "bundles" AS b WHERE b."id" = 'forever-little') = '20';
--> statement-breakpoint
-- the photo line in the details says the bundle's own count (the site already shows the count above; this keeps the
-- saved line the same), English and Spanish
UPDATE "bundle_inclusions" AS i SET "text" = regexp_replace(i."text", '^\s*\d+', btrim(b."photos_label"))
FROM "bundles" AS b
WHERE i."bundle_id" = b."id" AND b."id" IN ('tiny-life-at-home', 'forever-little') AND btrim(b."photos_label") ~ '^\d+$'
  AND i."text" ~* '^\s*\d+\s.*photos';
--> statement-breakpoint
UPDATE "bundle_inclusion_translations" AS t SET "text" = regexp_replace(t."text", '^\s*\d+', btrim(b."photos_label")), "updated_at" = now()
FROM "bundles" AS b
WHERE t."bundle_id" = b."id" AND t."locale" = 'es' AND b."id" IN ('tiny-life-at-home', 'forever-little') AND btrim(b."photos_label") ~ '^\d+$'
  AND t."text" ~* '^\s*\d+\s.*fotos';
--> statement-breakpoint
-- and no "New" label on Tiny Life at Home any more (owner, Dec 20), English and Spanish
UPDATE "bundles" SET "badge" = NULL, "badge_ends_on" = NULL, "updated_at" = now()
WHERE "id" = 'tiny-life-at-home' AND lower(btrim("badge")) = 'new';
--> statement-breakpoint
UPDATE "bundle_translations" SET "badge" = NULL, "updated_at" = now()
WHERE "bundle_id" = 'tiny-life-at-home' AND "locale" = 'es' AND lower(btrim("badge")) = 'nuevo';
