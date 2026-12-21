-- Owner, Dec 20: a family can ask for some of their picks in black and white. The first few are free (3 to start) and
-- each one after that has a price ($5 to start), added to their balance when they send their picks. Both are edited in
-- /admin → Pricing → Photo extras.
ALTER TABLE "gallery_picks" ADD COLUMN IF NOT EXISTS "bw" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "photo_extras_settings" ADD COLUMN IF NOT EXISTS "bw_free" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "photo_extras_settings" ADD COLUMN IF NOT EXISTS "bw_photo_cents" integer DEFAULT 500 NOT NULL;--> statement-breakpoint
ALTER TABLE "photo_extras_settings" ADD CONSTRAINT "photo_extras_settings_bw_check" CHECK ("photo_extras_settings"."bw_free" between 0 and 100 and "photo_extras_settings"."bw_photo_cents" between 100 and 100000);
