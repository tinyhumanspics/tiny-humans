-- Owner, Dec 13: a family who kept their photos private is asked once more in their gallery, after they send their picks.
-- "No, thanks" is kept here, so the gallery doesn't ask again. Add-only, safe to run twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "portfolio_declined_at" timestamp with time zone;
