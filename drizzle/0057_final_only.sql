-- Brief 09 (owner, Dec 5): a family whose sneak peek and picks happened on Pixieset can get their finished photos on
-- the new gallery ("Deliver on the new site instead" on their card). Add-only, safe to run twice.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "final_only" boolean DEFAULT false NOT NULL;
