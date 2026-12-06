ALTER TABLE "block_types" ADD COLUMN "kcal_per_hour" integer;--> statement-breakpoint
ALTER TABLE "blocks" ADD COLUMN "done_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "blocks" ADD COLUMN "kcal" integer;