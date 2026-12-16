-- Owner, Dec 15: switches on each family's card. "Full edited gallery" (every photo edited, nothing to choose, also
-- for a family who paid another way), "Let them download the sneak peek" (the original RAW files, off by default) and
-- "Let them download the finished photos" (on by default: today's rule, open once paid), and when "your RAW files are
-- ready" was last emailed. Add-only, safe twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "full_gallery" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "peek_downloads" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "final_downloads" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "raw_ready_at" timestamp with time zone;
