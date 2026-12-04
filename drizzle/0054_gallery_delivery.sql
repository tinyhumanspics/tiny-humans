-- Brief 09, session 3 (owner, Dec 4): delivering the gallery. The family link's number ("Make a new link" counts up,
-- so an old link never works again), when the owner last emailed "your extra photos are ready", and the watermark on
-- finished photos until the balance is paid (a switch in "3 · Deliver", on by default). Add-only, safe to run twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "family_link_version" integer;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "extras_ready_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "final_watermark" boolean DEFAULT true NOT NULL;
