-- Settings › account: an optional mobile number, email changes waiting for their link,
-- data export requests (at most one a day, files kept 7 days) and the administrator
-- action that signs a candidate out of every device.

-- CreateEnum
CREATE TYPE "DataExportStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'EXPIRED');

-- AlterEnum
ALTER TYPE "AdminUserAction" ADD VALUE 'SIGN_OUT_EVERYWHERE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "mobile_number" VARCHAR(16);

-- CreateTable
CREATE TABLE "user_email_changes" (
    "user_id" UUID NOT NULL,
    "new_email" CITEXT NOT NULL,
    "token_digest" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "sent_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_count" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_email_changes_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_data_exports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "DataExportStatus" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(3) NOT NULL,
    "ready_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "object_key" VARCHAR(255),
    "size_bytes" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_data_exports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_changes_token_digest_key" ON "user_email_changes"("token_digest");

-- CreateIndex
CREATE INDEX "user_email_changes_new_email_idx" ON "user_email_changes"("new_email");

-- CreateIndex
CREATE INDEX "user_data_exports_user_id_requested_at_idx" ON "user_data_exports"("user_id", "requested_at");

-- CreateIndex
CREATE INDEX "user_data_exports_status_requested_at_idx" ON "user_data_exports"("status", "requested_at");

-- CreateIndex
CREATE INDEX "user_data_exports_status_expires_at_idx" ON "user_data_exports"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "user_email_changes" ADD CONSTRAINT "user_email_changes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_data_exports" ADD CONSTRAINT "user_data_exports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
