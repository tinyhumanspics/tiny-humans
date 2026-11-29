ALTER TABLE "bundles" ADD COLUMN "badge_ends_on" date;--> statement-breakpoint
-- Owner, Nov 28: Tiny Life at Home, a candid 2-hour session at home with a short film ($449, 25 photos, no backdrops),
-- listed after the newborn bundles with a "New" label for its first 30 days. It only adds rows: the other bundles, their
-- prices and offers stay exactly as the owner set them. The owner edits it in /admin -> Pricing. Safe to run twice.
INSERT INTO "bundles" ("id", "name", "description", "regular_price_cents", "duration_minutes", "duration_label", "photos_label", "badge", "badge_ends_on", "active", "show_on_landing", "sort_order")
SELECT 'tiny-life-at-home', 'Tiny Life at Home', 'Candid at home: baby, parents and siblings, just as you are, in your own home.', 44900, 120, 'Up to 2 hours', '25', 'New',
  (now() AT TIME ZONE 'America/New_York')::date + 30, true, true, coalesce(max("sort_order"), 0) + 1
FROM "bundles"
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "bundle_inclusions" ("bundle_id", "position", "text")
SELECT 'tiny-life-at-home', v."position", v."text"
FROM (VALUES (0, 'Up to 2 hours'), (1, 'Baby + parents + siblings'), (2, 'No backdrops, no posing'), (3, '25 candid photos'), (4, 'A 30–60 second tiny movie')) AS v("position", "text")
WHERE NOT EXISTS (SELECT 1 FROM "bundle_inclusions" i WHERE i."bundle_id" = 'tiny-life-at-home');
--> statement-breakpoint
-- Spanish (a draft for Alondra): the name stays the brand name, "Sesión en casa" leads the looks line
INSERT INTO "bundle_translations" ("bundle_id", "locale", "name", "description", "badge")
VALUES ('tiny-life-at-home', 'es', 'Tiny Life at Home', 'Sesión en casa: tu bebé, papá, mamá y hermanos, tal como son, en tu propio hogar.', 'Nuevo')
ON CONFLICT ("bundle_id", "locale") DO NOTHING;
--> statement-breakpoint
INSERT INTO "bundle_inclusion_translations" ("bundle_id", "locale", "position", "text")
VALUES ('tiny-life-at-home', 'es', 0, 'Hasta 2 horas'), ('tiny-life-at-home', 'es', 1, 'Bebé + papá, mamá y hermanos'), ('tiny-life-at-home', 'es', 2, 'Sin fondos y sin poses'),
  ('tiny-life-at-home', 'es', 3, '25 fotos espontáneas'), ('tiny-life-at-home', 'es', 4, 'Una película corta de 30 a 60 segundos')
ON CONFLICT ("bundle_id", "locale", "position") DO NOTHING;
--> statement-breakpoint
-- Twins and extra family members: the same terms as Our Family Story (the owner's own numbers, copied, not invented)
INSERT INTO "bundle_addons" ("bundle_id", "kind", "name", "active", "unit_price_cents", "extra_minutes", "extra_photos", "max_quantity", "sort_order")
SELECT 'tiny-life-at-home', a."kind", a."name", a."active", a."unit_price_cents", a."extra_minutes", a."extra_photos", a."max_quantity", a."sort_order"
FROM "bundle_addons" a
WHERE a."bundle_id" = 'forever-little' AND a."kind" IN ('extra_baby', 'extra_person')
ON CONFLICT ("bundle_id", "kind") DO NOTHING;
--> statement-breakpoint
-- The offer running on the other bundles (the 10% Christmas Offer on Nov 28) applies to it the same way (owner, brief):
-- the same percent off its own price, the same label, Spanish label and last day, copied from the first bundle carrying
-- a live whole-percent offer with its Spanish label (an English label alone would hide /es). Nothing changes when no
-- offer runs.
UPDATE "bundles" t SET "offer_enabled" = true, "offer_price_cents" = round(t."regular_price_cents" * (100 - s."pct") / 100.0)::int,
  "offer_label" = s."offer_label", "offer_ends_on" = s."offer_ends_on", "updated_at" = now()
FROM (
  SELECT b."offer_label", b."offer_ends_on", round((1 - b."offer_price_cents"::numeric / b."regular_price_cents") * 100) AS "pct"
  FROM "bundles" b JOIN "bundle_translations" st ON st."bundle_id" = b."id" AND st."locale" = 'es' AND st."offer_label" IS NOT NULL
  WHERE b."id" <> 'tiny-life-at-home' AND b."active" AND b."offer_enabled" AND b."offer_price_cents" IS NOT NULL AND b."regular_price_cents" > 0
    AND (b."offer_ends_on" IS NULL OR b."offer_ends_on" >= (now() AT TIME ZONE 'America/New_York')::date)
  ORDER BY b."sort_order", b."created_at"
  LIMIT 1
) s
WHERE t."id" = 'tiny-life-at-home' AND NOT t."offer_enabled" AND t."offer_price_cents" IS NULL AND s."pct" BETWEEN 1 AND 90
  AND EXISTS (SELECT 1 FROM "bundle_translations" x WHERE x."bundle_id" = 'tiny-life-at-home' AND x."locale" = 'es');
--> statement-breakpoint
UPDATE "bundle_translations" tt SET "offer_label" = s."offer_label_es", "updated_at" = now()
FROM (
  SELECT b."offer_label", st."offer_label" AS "offer_label_es"
  FROM "bundles" b JOIN "bundle_translations" st ON st."bundle_id" = b."id" AND st."locale" = 'es' AND st."offer_label" IS NOT NULL
  WHERE b."id" <> 'tiny-life-at-home' AND b."active" AND b."offer_enabled" AND b."offer_price_cents" IS NOT NULL AND b."regular_price_cents" > 0
    AND (b."offer_ends_on" IS NULL OR b."offer_ends_on" >= (now() AT TIME ZONE 'America/New_York')::date)
  ORDER BY b."sort_order", b."created_at"
  LIMIT 1
) s
WHERE tt."bundle_id" = 'tiny-life-at-home' AND tt."locale" = 'es' AND tt."offer_label" IS NULL
  AND (SELECT t."offer_label" FROM "bundles" t WHERE t."id" = 'tiny-life-at-home') = s."offer_label";
