-- AlterTable
ALTER TABLE "users" ADD COLUMN     "home_intro_seen_at" TIMESTAMPTZ(3);

-- Candidates who already finished onboarding are past their first visit to Home.
UPDATE "users" SET "home_intro_seen_at" = "onboarding_completed_at" WHERE "onboarding_completed_at" IS NOT NULL;
