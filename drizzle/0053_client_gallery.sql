-- Brief 09 (owner, Dec 3): our own client gallery instead of Pixieset. The "Client gallery" switch (off: nothing changes
-- for families), each family's OneDrive folders and gallery stage, their picks and favorites, and the sign-in codes
-- (hashes only). Photos stay in OneDrive: these tables keep OneDrive item ids, never the photos. Add-only, safe to run twice.
CREATE TABLE IF NOT EXISTS "gallery_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_settings_single_row" CHECK ("gallery_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "galleries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"stage" text DEFAULT 'new' NOT NULL,
	"client_folder_id" text,
	"peek_folder_id" text,
	"final_folder_id" text,
	"picks_folder_id" text,
	"folder_name" text,
	"folder_source" text,
	"folder_error" text,
	"folder_tried_at" timestamp with time zone,
	"pick_limit" integer,
	"watermark" boolean DEFAULT true NOT NULL,
	"cover_item_id" text,
	"note" text,
	"sneak_peek_sent_at" timestamp with time zone,
	"picks_sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"closes_at" timestamp with time zone,
	"closing_reminder_sent_at" timestamp with time zone,
	"family_token_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "galleries_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "galleries_stage_check" CHECK ("galleries"."stage" in ('new', 'peek', 'editing', 'final', 'closed')),
	CONSTRAINT "galleries_folder_source_check" CHECK ("galleries"."folder_source" is null or "galleries"."folder_source" in ('made', 'linked')),
	CONSTRAINT "galleries_pick_limit_check" CHECK ("galleries"."pick_limit" is null or "galleries"."pick_limit" between 1 and 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "galleries_booking_idx" ON "galleries" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "galleries_family_token_idx" ON "galleries" USING btree ("family_token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "galleries_folder_retry_idx" ON "galleries" USING btree ("folder_tried_at") WHERE "galleries"."client_folder_id" is null;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gallery_picks" (
	"gallery_id" uuid NOT NULL,
	"item_id" text NOT NULL,
	"file_name" text NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_picks_gallery_id_item_id_pk" PRIMARY KEY("gallery_id","item_id"),
	CONSTRAINT "gallery_picks_gallery_id_galleries_id_fk" FOREIGN KEY ("gallery_id") REFERENCES "public"."galleries"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gallery_favorites" (
	"gallery_id" uuid NOT NULL,
	"item_id" text NOT NULL,
	"file_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_favorites_gallery_id_item_id_pk" PRIMARY KEY("gallery_id","item_id"),
	CONSTRAINT "gallery_favorites_gallery_id_galleries_id_fk" FOREIGN KEY ("gallery_id") REFERENCES "public"."galleries"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gallery_login_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_hash" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gallery_login_codes_email_idx" ON "gallery_login_codes" USING btree ("email_hash","created_at");
