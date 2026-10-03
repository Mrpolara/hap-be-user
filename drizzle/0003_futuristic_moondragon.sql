ALTER TABLE "user_auth_identities" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "user_auth_identities" CASCADE;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email" varchar(255);--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_e164_idx" ON "users" USING btree ("phone_e164");--> statement-breakpoint
DROP TYPE "public"."auth_provider";--> statement-breakpoint
DROP TYPE "public"."otp_purpose";