-- Owner, Nov 28: the Tiny Life at Home add-on on the newborn bundles: +$199, +45 minutes, +10 candid photos and a
-- 25–35 second tiny movie, same visit. One row per bundle (kind 'film'), edited in /admin -> Pricing like twins; offers
-- and codes never apply to it. Never on Tiny Life at Home itself (that bundle has no row).
-- destructive-ok: the add-on kind check is replaced to also allow 'film'; no row or column is removed.
ALTER TABLE "bundle_addons" DROP CONSTRAINT IF EXISTS "bundle_addons_kind_check";
--> statement-breakpoint
ALTER TABLE "bundle_addons" ADD CONSTRAINT "bundle_addons_kind_check" CHECK ("bundle_addons"."kind" in ('extra_baby', 'extra_person', 'film'));
--> statement-breakpoint
INSERT INTO "bundle_addons" ("bundle_id", "kind", "name", "active", "unit_price_cents", "extra_minutes", "extra_photos", "max_quantity", "sort_order")
SELECT b."id", 'film', 'Tiny Life at Home moments', true, 19900, 45, 10, 1, 2
FROM "bundles" b
WHERE b."id" IN ('little-moments', 'our-little-story', 'forever-little')
ON CONFLICT ("bundle_id", "kind") DO NOTHING;
--> statement-breakpoint
-- With the add-on the family joins the film: up to 5 people counting baby, then the same extra-person charge as
-- Our Family Story (the owner's numbers, copied). Only charged when the family says more than 5 on their link.
INSERT INTO "bundle_addons" ("bundle_id", "kind", "name", "active", "unit_price_cents", "extra_minutes", "extra_photos", "max_quantity", "sort_order")
SELECT b."id", a."kind", a."name", a."active", a."unit_price_cents", a."extra_minutes", a."extra_photos", a."max_quantity", a."sort_order"
FROM "bundles" b JOIN "bundle_addons" a ON a."bundle_id" = 'forever-little' AND a."kind" = 'extra_person'
WHERE b."id" IN ('little-moments', 'our-little-story')
ON CONFLICT ("bundle_id", "kind") DO NOTHING;
