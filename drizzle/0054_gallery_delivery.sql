-- Brief 09, session 3 (owner, Dec 4): delivering the gallery. The family link's number ("Make a new link" counts up,
-- so an old link never works again) and when the owner last emailed "your extra photos are ready". Add-only, safe to
-- run twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "family_link_version" integer;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "extras_ready_at" timestamp with time zone;
