-- Owner, Dec 19: every time a family sends picks is a round (Round 1 = their first picks; Round 2, 3… = more photos
-- after delivery), so the owner sees which ones to edit. New bookings get numbered folders (1 Sneak peek, 2 Their
-- picks with a folder per round, 3 Finished pictures, 4 Video). Add-only, safe twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "numbered_folders" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "gallery_picks" ADD COLUMN IF NOT EXISTS "round_no" integer;
