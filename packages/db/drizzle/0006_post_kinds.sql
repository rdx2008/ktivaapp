CREATE TYPE "public"."post_kind" AS ENUM('post', 'win', 'question', 'tip');--> statement-breakpoint
ALTER TABLE "post_comments" ADD COLUMN "best_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "post_likes" ADD COLUMN "reaction" text DEFAULT 'like' NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "kind" "post_kind" DEFAULT 'post' NOT NULL;