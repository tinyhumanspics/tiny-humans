-- Owner, Dec 19: "Clean up the folder" once a gallery has closed moves the sneak peek and picks folders to OneDrive's
-- Recycle bin (Finished pictures and the video stay); this is when it was done. Add-only, safe twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "cleaned_up_at" timestamp with time zone;
