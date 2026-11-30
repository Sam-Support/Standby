ALTER TABLE "events" ADD COLUMN "review_status" "review_status" DEFAULT 'valide' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "submitted_by_company_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "submitted_by" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "proposal_note" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "reviewed_by" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "logo_source_url" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "logo_fetch_error" text;--> statement-breakpoint
ALTER TABLE "freelancers" ADD COLUMN "photo_path" text;--> statement-breakpoint
ALTER TABLE "freelancers" ADD COLUMN "other_cities" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "freelancers" ADD COLUMN "referred_by" text;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_submitted_by_company_id_companies_id_fk" FOREIGN KEY ("submitted_by_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_submitted_by_company_idx" ON "events" USING btree ("submitted_by_company_id");