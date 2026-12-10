ALTER TABLE "companies" ADD COLUMN "logo_path" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "logo_width" integer;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "logo_height" integer;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "logo_reference_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "freelancers" ADD COLUMN "public_profile_consent_at" timestamp with time zone;