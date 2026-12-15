-- Owner, Dec 15: Cozy Wrap is every bundle's first look, and each look after it gets ONE prop the family picks (Little
-- Nest, Swing Time or Dreamland), on the Prepare page or their pay link, saved with their backdrops. One new column,
-- empty for every booking so far. Add-only, safe to run twice.
ALTER TABLE "booking_backdrops" ADD COLUMN IF NOT EXISTS "props" jsonb DEFAULT '[]'::jsonb NOT NULL;
