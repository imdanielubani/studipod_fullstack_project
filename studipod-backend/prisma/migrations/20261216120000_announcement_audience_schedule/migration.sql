-- Notifications › Announcements: who an announcement goes to (home country, exam, verified
-- email) and sending at a chosen time, which can be cancelled until it starts.

-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "audience" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "cancelled_at" TIMESTAMPTZ(3),
ADD COLUMN     "cancelled_by_id" UUID,
ADD COLUMN     "scheduled_at" TIMESTAMPTZ(3),
ADD COLUMN     "started_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "announcements_status_scheduled_at_idx" ON "announcements"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "announcements_cancelled_by_id_idx" ON "announcements"("cancelled_by_id");

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

