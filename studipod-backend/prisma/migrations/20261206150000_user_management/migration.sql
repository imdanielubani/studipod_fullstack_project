-- CreateEnum
CREATE TYPE "DeactivationRequestStatus" AS ENUM ('PENDING', 'DECLINED', 'APPROVED');

-- CreateEnum
CREATE TYPE "AdminUserAction" AS ENUM ('REACTIVATE', 'BLOCK', 'UNBLOCK', 'SHOW_CONTACT', 'APPROVE_DEACTIVATION');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UserStatus" ADD VALUE 'BLOCKED';
ALTER TYPE "UserStatus" ADD VALUE 'DEACTIVATED';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "restricted_at" TIMESTAMPTZ(3),
ADD COLUMN     "restriction_details" VARCHAR(1000),
ADD COLUMN     "restriction_reason" VARCHAR(40);

-- CreateTable
CREATE TABLE "user_deactivation_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reason" VARCHAR(40) NOT NULL,
    "details" VARCHAR(1000),
    "status" "DeactivationRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(3) NOT NULL,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "decided_at" TIMESTAMPTZ(3),
    "decided_by_id" UUID,
    "decline_message" VARCHAR(1000),
    "erase_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_deactivation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_user_action_challenges" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" "AdminUserAction" NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "details" VARCHAR(1000),
    "code_digest" VARCHAR(64) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_available_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts_remaining" INTEGER NOT NULL,
    "resend_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admin_user_action_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_contact_reveals" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_contact_reveals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_deactivation_requests_user_id_key" ON "user_deactivation_requests"("user_id");

-- CreateIndex
CREATE INDEX "user_deactivation_requests_status_due_at_idx" ON "user_deactivation_requests"("status", "due_at");

-- CreateIndex
CREATE INDEX "user_deactivation_requests_status_erase_at_idx" ON "user_deactivation_requests"("status", "erase_at");

-- CreateIndex
CREATE INDEX "admin_user_action_challenges_administrator_id_idx" ON "admin_user_action_challenges"("administrator_id");

-- CreateIndex
CREATE INDEX "admin_user_action_challenges_user_id_idx" ON "admin_user_action_challenges"("user_id");

-- CreateIndex
CREATE INDEX "admin_contact_reveals_administrator_id_user_id_expires_at_idx" ON "admin_contact_reveals"("administrator_id", "user_id", "expires_at");

-- CreateIndex
CREATE INDEX "users_status_created_at_idx" ON "users"("status", "created_at");

-- AddForeignKey
ALTER TABLE "user_deactivation_requests" ADD CONSTRAINT "user_deactivation_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_deactivation_requests" ADD CONSTRAINT "user_deactivation_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_user_action_challenges" ADD CONSTRAINT "admin_user_action_challenges_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_user_action_challenges" ADD CONSTRAINT "admin_user_action_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_contact_reveals" ADD CONSTRAINT "admin_contact_reveals_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_contact_reveals" ADD CONSTRAINT "admin_contact_reveals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

