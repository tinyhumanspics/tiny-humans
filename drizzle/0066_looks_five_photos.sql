-- Owner, Dec 15 (later the same day): an extra look adds 5 edited photos, not 3 (still $75); only bundles still at 3
-- change (a number he set in /admin -> Pricing stays). Looks already on a booking keep their photos. Tiny Life at Home
-- gets looks too: no posed looks are included, so he adds any of the four (Cozy Wrap, Little Nest, Swing Time,
-- Dreamland) in Leads, each an extra look at $75 with 5 photos; families don't add them online. Safe twice.
UPDATE "bundle_addons" SET "extra_photos" = 5, "updated_at" = now()
WHERE "kind" = 'extra_look' AND "extra_photos" = 3;
--> statement-breakpoint
INSERT INTO "bundle_addons" ("bundle_id", "kind", "name", "active", "unit_price_cents", "extra_minutes", "extra_photos", "max_quantity", "sort_order")
SELECT b."id", 'extra_look', 'Extra look', true, 7500, 0, 5, 4, 3
FROM "bundles" b
WHERE b."id" = 'tiny-life-at-home'
ON CONFLICT ("bundle_id", "kind") DO NOTHING;
