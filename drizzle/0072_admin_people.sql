-- Owner, Dec 18: people he adds (his brother, who edits) sign in to /admin with their own email and password. The
-- password is stored only as a scrypt hash; the invite link's token only as a sha256. Add-only, safe twice.
CREATE TABLE IF NOT EXISTS "admin_people" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "password_hash" text,
  "invite_hash" text,
  "invite_expires_at" timestamp with time zone,
  "sessions_from" timestamp with time zone,
  "last_sign_in_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "admin_people_email_idx" ON "admin_people" (lower("email"));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "admin_people_invite_idx" ON "admin_people" ("invite_hash");
