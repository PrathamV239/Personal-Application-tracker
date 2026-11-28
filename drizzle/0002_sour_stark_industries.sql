ALTER TABLE "followup_log" ADD COLUMN "action" text DEFAULT 'followed_up' NOT NULL;--> statement-breakpoint
ALTER TABLE "followup_log" ADD COLUMN "prev_follow_up_due" date;--> statement-breakpoint
ALTER TABLE "followup_log" ADD COLUMN "prev_status" text;--> statement-breakpoint
ALTER TABLE "followup_log" ADD COLUMN "prev_follow_ups_done" integer DEFAULT 0;