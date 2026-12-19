-- Owner, Dec 18: what a family chooses after delivery ("Reopen sneak peek" on a finished gallery) goes into its own
-- OneDrive folder, "New picks", so he knows which ones to edit. Add-only, safe twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "new_picks_folder_id" text;
