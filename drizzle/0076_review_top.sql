-- Owner, Dec 19: he chooses which review is the quote at the top of the English pages and of the Spanish pages (home and
-- ad page). At most one per language. Add-only, safe twice.
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "top_en" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "top_es" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reviews_top_en_idx" ON "reviews" ("top_en") WHERE "top_en";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reviews_top_es_idx" ON "reviews" ("top_es") WHERE "top_es";
