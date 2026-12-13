-- Account plans: Free (everyone, by default) or Plus. Billing doesn't exist yet, so
-- administrators set the plan in Users. Creating a study group needs Plus.

-- CreateEnum
CREATE TYPE "Plan" AS ENUM ('FREE', 'PLUS');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "plan" "Plan" NOT NULL DEFAULT 'FREE',
ADD COLUMN     "plan_updated_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "users_plan_idx" ON "users"("plan");
