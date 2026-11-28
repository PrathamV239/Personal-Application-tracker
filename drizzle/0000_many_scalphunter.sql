CREATE TABLE "channels" (
	"id" serial PRIMARY KEY NOT NULL,
	"card" text NOT NULL,
	"name" text NOT NULL,
	"key" text NOT NULL,
	"mode" text NOT NULL,
	"needs_company" boolean DEFAULT false NOT NULL,
	"needs_role" boolean DEFAULT false NOT NULL,
	"show_contact" boolean DEFAULT false NOT NULL,
	"show_jd" boolean DEFAULT false NOT NULL,
	"has_followup" boolean DEFAULT false NOT NULL,
	"followup_first_days" integer DEFAULT 3 NOT NULL,
	"followup_gap_days" integer DEFAULT 4 NOT NULL,
	"followup_max" integer DEFAULT 2 NOT NULL,
	"counts_as_application" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "channels_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "checklist_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"note" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checklist_log" (
	"item_id" integer NOT NULL,
	"done_on" date NOT NULL,
	CONSTRAINT "checklist_log_item_id_done_on_pk" PRIMARY KEY("item_id","done_on")
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"channel_id" integer NOT NULL,
	"applied_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"company" text,
	"role" text,
	"contact" text,
	"job_url" text,
	"jd_text" text,
	"resume" text,
	"found_via" text,
	"notes" text,
	"status" text DEFAULT 'applied' NOT NULL,
	"status_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"follow_up_due" date,
	"follow_ups_done" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "followup_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"entry_id" uuid NOT NULL,
	"done_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_searches" (
	"id" serial PRIMARY KEY NOT NULL,
	"checklist_item_id" integer,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checklist_log" ADD CONSTRAINT "checklist_log_item_id_checklist_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."checklist_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."channels"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "followup_log" ADD CONSTRAINT "followup_log_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_checklist_item_id_checklist_items_id_fk" FOREIGN KEY ("checklist_item_id") REFERENCES "public"."checklist_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entries_applied_on_idx" ON "entries" USING btree ("applied_on");--> statement-breakpoint
CREATE INDEX "entries_channel_applied_on_idx" ON "entries" USING btree ("channel_id","applied_on");--> statement-breakpoint
CREATE INDEX "entries_follow_up_due_idx" ON "entries" USING btree ("follow_up_due");--> statement-breakpoint
CREATE INDEX "entries_lower_company_idx" ON "entries" USING btree (lower("company"));