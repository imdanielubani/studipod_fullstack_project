-- Two-step verification for candidates: an authenticator app (TOTP) with single-use
-- recovery codes, and the administrator action that turns it off.

-- AlterEnum
ALTER TYPE "AdminUserAction" ADD VALUE 'RESET_TWO_STEP';

-- CreateTable
CREATE TABLE "user_two_step" (
    "user_id" UUID NOT NULL,
    "secret" VARCHAR(255),
    "enabled_at" TIMESTAMPTZ(3),
    "last_used_step" INTEGER,
    "pending_secret" VARCHAR(255),
    "pending_expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_two_step_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_recovery_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_digest" VARCHAR(64) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_recovery_codes_user_id_code_digest_key" ON "user_recovery_codes"("user_id", "code_digest");

-- AddForeignKey
ALTER TABLE "user_two_step" ADD CONSTRAINT "user_two_step_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_recovery_codes" ADD CONSTRAINT "user_recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
