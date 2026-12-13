-- Group reports: candidates report a whole study group to StudiPod, and message reports
-- remember which group chat they came from.


-- CreateEnum
CREATE TYPE "GroupReportStatus" AS ENUM ('OPEN', 'RESOLVED');

-- AlterTable
ALTER TABLE "user_reports" ADD COLUMN     "group_id" UUID;

-- CreateTable
CREATE TABLE "group_reports" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" "UserReportReason" NOT NULL,
    "details" VARCHAR(500),
    "status" "GroupReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(3),
    "resolution_note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "group_reports_group_id_status_idx" ON "group_reports"("group_id", "status");

-- CreateIndex
CREATE INDEX "group_reports_reporter_id_idx" ON "group_reports"("reporter_id");

-- CreateIndex
CREATE INDEX "group_reports_resolved_by_id_idx" ON "group_reports"("resolved_by_id");

-- CreateIndex
CREATE INDEX "user_reports_group_id_idx" ON "user_reports"("group_id");

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_reports" ADD CONSTRAINT "group_reports_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_reports" ADD CONSTRAINT "group_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_reports" ADD CONSTRAINT "group_reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Reports already sent from a group chat: the group their messages came from.
UPDATE "user_reports" AS r
SET "group_id" = c."group_id"
FROM "user_report_messages" AS rm
JOIN "messages" AS m ON m."id" = rm."message_id"
JOIN "conversations" AS c ON c."id" = m."conversation_id"
WHERE rm."report_id" = r."id" AND c."group_id" IS NOT NULL AND r."group_id" IS NULL;

-- One open report per person per group.
CREATE UNIQUE INDEX "group_reports_open_key" ON "group_reports" ("group_id", "reporter_id") WHERE "status" = 'OPEN';

-- Message reasons only, and "other" needs details. A resolved report has when and a note.
ALTER TABLE "group_reports" ADD CONSTRAINT "group_reports_reason_check" CHECK ("reason" IN ('SPAM', 'HARASSMENT', 'OFFENSIVE', 'OTHER'));
ALTER TABLE "group_reports" ADD CONSTRAINT "group_reports_details_check" CHECK ("reason" <> 'OTHER' OR "details" IS NOT NULL);
ALTER TABLE "group_reports" ADD CONSTRAINT "group_reports_resolution_check" CHECK (
  ("status" = 'OPEN' AND "resolved_at" IS NULL AND "resolution_note" IS NULL)
  OR ("status" = 'RESOLVED' AND "resolved_at" IS NOT NULL AND "resolution_note" IS NOT NULL)
);
