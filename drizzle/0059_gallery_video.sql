-- Owner, Dec 12: Tiny Life at Home families get a video. Their OneDrive folder has a "Finalized video" folder too; its
-- id is kept here and the video shows in their gallery next to the photos. Add-only, safe to run twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "video_folder_id" text;
