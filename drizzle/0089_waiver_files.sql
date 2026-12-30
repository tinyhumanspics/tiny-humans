-- Owner, Dec 29: every signed waiver is saved as a PDF in his OneDrive (Tiny Humans/Waivers), named after the baby and
-- what the family said yes to. This keeps which file is whose and which release it holds. Nothing existing changes.
CREATE TABLE IF NOT EXISTS "waiver_files" (
	"booking_reference" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"file_id" text,
	"waiver_id" uuid,
	"status" text,
	"saved_at" timestamp with time zone,
	CONSTRAINT "waiver_files_name_unique" UNIQUE("name")
);
