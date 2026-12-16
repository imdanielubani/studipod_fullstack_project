-- Scheduled reminders and digests: one row per notice and occasion, inserted before sending
-- so each fires once; and when an exam's country was told it is new in the Exam directory.

-- AlterTable
ALTER TABLE "catalogue_exams" ADD COLUMN     "directory_notified_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "scheduled_notices" (
    "user_id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "occasion" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_notices_pkey" PRIMARY KEY ("user_id","key","occasion")
);

-- CreateIndex
CREATE INDEX "scheduled_notices_key_created_at_idx" ON "scheduled_notices"("key", "created_at");

-- AddForeignKey
ALTER TABLE "scheduled_notices" ADD CONSTRAINT "scheduled_notices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

