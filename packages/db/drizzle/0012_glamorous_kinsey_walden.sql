CREATE TYPE "public"."fast_source" AS ENUM('manual', 'solver');--> statement-breakpoint
CREATE TABLE "fasts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"planned_starts_at" timestamp with time zone,
	"planned_ends_at" timestamp with time zone,
	"goal_min" integer NOT NULL,
	"source" "fast_source" NOT NULL,
	"pinned" boolean DEFAULT true NOT NULL,
	"goal_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fasts" ADD CONSTRAINT "fasts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fasts_user_starts" ON "fasts" USING btree ("user_id","starts_at");