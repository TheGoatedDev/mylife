CREATE TYPE "public"."email_status" AS ENUM('sent', 'failed', 'off');--> statement-breakpoint
ALTER TABLE "redemptions" ADD COLUMN "email_status" "email_status" DEFAULT 'off' NOT NULL;--> statement-breakpoint
ALTER TABLE "reward_settings" ADD COLUMN "cc" text[] DEFAULT '{}' NOT NULL;