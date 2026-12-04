-- Owner, Dec 4: the client gallery (OneDrive) is how families get their photos from now on; Pixieset only for families
-- who already got a Pixieset sneak peek. Turns the /admin → Settings switch on once; the owner can still turn it off there.
INSERT INTO "gallery_settings" ("id", "enabled", "updated_at") VALUES (1, true, now()) ON CONFLICT ("id") DO UPDATE SET "enabled" = true, "updated_at" = now();
