-- Owner, Dec 17: he drags the finished photos into the order he wants on the family's card, and their gallery shows
-- them in that order (OneDrive item ids; photos not in the list follow, A to Z). Add-only, safe twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "final_order" jsonb;
