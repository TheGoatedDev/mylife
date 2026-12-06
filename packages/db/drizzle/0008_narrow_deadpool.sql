-- Hand-edited: backfills ids, names and feed ids so an existing Proton link and its busy time carry over.
ALTER TABLE "calendar_feeds" DROP CONSTRAINT "calendar_feeds_pkey";--> statement-breakpoint
ALTER TABLE "calendar_feeds" ADD COLUMN "id" text;--> statement-breakpoint
UPDATE "calendar_feeds" SET "id" = md5(random()::text || clock_timestamp()::text || "user_id");--> statement-breakpoint
ALTER TABLE "calendar_feeds" ALTER COLUMN "id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar_feeds" ADD PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "calendar_feeds" ADD COLUMN "name" text DEFAULT 'Proton' NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar_feeds" ALTER COLUMN "name" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "calendar_feeds" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "calendar_feeds_user" ON "calendar_feeds" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "busy_events" ADD COLUMN "feed_id" text;--> statement-breakpoint
UPDATE "busy_events" SET "feed_id" = f."id" FROM "calendar_feeds" f WHERE f."user_id" = "busy_events"."user_id";--> statement-breakpoint
DELETE FROM "busy_events" WHERE "feed_id" IS NULL;--> statement-breakpoint
ALTER TABLE "busy_events" ALTER COLUMN "feed_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "busy_events" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "busy_events" ADD CONSTRAINT "busy_events_feed_id_calendar_feeds_id_fk" FOREIGN KEY ("feed_id") REFERENCES "public"."calendar_feeds"("id") ON DELETE cascade ON UPDATE no action;
