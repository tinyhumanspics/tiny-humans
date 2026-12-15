-- Owner, Dec 15: an extra look, one more prop past the included ones, $75 with 3 more edited photos. Families add it
-- on their Prepare page or pay link, or the owner adds it in Leads; it goes on the pay link. Our Little Story and Our
-- Family Story only (never Little Moments or Tiny Life at Home). Edited in /admin -> Pricing. The session length
-- doesn't change (0 extra minutes). One row per bundle, kind 'extra_look'; safe to run twice.
-- destructive-ok: the add-on kind check is replaced to also allow 'extra_look'; no row or column is removed.
ALTER TABLE "bundle_addons" DROP CONSTRAINT IF EXISTS "bundle_addons_kind_check";
--> statement-breakpoint
ALTER TABLE "bundle_addons" ADD CONSTRAINT "bundle_addons_kind_check" CHECK ("bundle_addons"."kind" in ('extra_baby', 'extra_person', 'film', 'extra_look'));
--> statement-breakpoint
INSERT INTO "bundle_addons" ("bundle_id", "kind", "name", "active", "unit_price_cents", "extra_minutes", "extra_photos", "max_quantity", "sort_order")
SELECT b."id", 'extra_look', 'Extra look', true, 7500, 0, 3, 2, 3
FROM "bundles" b
WHERE b."id" IN ('our-little-story', 'forever-little')
ON CONFLICT ("bundle_id", "kind") DO NOTHING;
