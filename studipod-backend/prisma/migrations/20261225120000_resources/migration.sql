-- Resource library: study documents for an exam or a whole exam category, their pending
-- direct uploads, downloads, reports, and the admin header bell (admin_notifications).

-- CreateEnum
CREATE TYPE "ResourceFileType" AS ENUM ('PDF', 'DOC', 'DOCX', 'PPT', 'PPTX');

-- CreateEnum
CREATE TYPE "ResourceStatus" AS ENUM ('LIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "ResourceReportStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "resources" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1000) NOT NULL DEFAULT '',
    "exam_id" VARCHAR(120),
    "category_id" VARCHAR(60),
    "topic" VARCHAR(120),
    "uploader_id" UUID,
    "added_by_id" UUID,
    "file_key" VARCHAR(255) NOT NULL,
    "file_type" "ResourceFileType" NOT NULL,
    "content_type" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "original_file_name" VARCHAR(255) NOT NULL,
    "status" "ResourceStatus" NOT NULL DEFAULT 'LIVE',
    "removed_at" TIMESTAMPTZ(3),
    "removed_by_id" UUID,
    "removed_reason" VARCHAR(1000),
    "download_count" INTEGER NOT NULL DEFAULT 0,
    "seed_key" VARCHAR(80),
    "edited_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_uploads" (
    "id" UUID NOT NULL,
    "owner_id" UUID,
    "admin_id" UUID,
    "file_key" VARCHAR(255) NOT NULL,
    "file_type" "ResourceFileType" NOT NULL,
    "content_type" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_downloads" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_downloads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_downloaders" (
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "downloads" INTEGER NOT NULL DEFAULT 1,
    "first_downloaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_downloaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_downloaders_pkey" PRIMARY KEY ("resource_id","user_id")
);

-- CreateTable
CREATE TABLE "resource_reports" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" "UserReportReason" NOT NULL,
    "details" VARCHAR(500),
    "status" "ResourceReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(3),
    "resolution_note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notifications" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "type" VARCHAR(60) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(300) NOT NULL DEFAULT '',
    "link" VARCHAR(300),
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "resources_file_key_key" ON "resources"("file_key");

-- CreateIndex
CREATE UNIQUE INDEX "resources_seed_key_key" ON "resources"("seed_key");

-- CreateIndex
CREATE INDEX "resources_status_created_at_idx" ON "resources"("status", "created_at");

-- CreateIndex
CREATE INDEX "resources_status_download_count_idx" ON "resources"("status", "download_count");

-- CreateIndex
CREATE INDEX "resources_exam_id_idx" ON "resources"("exam_id");

-- CreateIndex
CREATE INDEX "resources_category_id_idx" ON "resources"("category_id");

-- CreateIndex
CREATE INDEX "resources_uploader_id_created_at_idx" ON "resources"("uploader_id", "created_at");

-- CreateIndex
CREATE INDEX "resources_added_by_id_idx" ON "resources"("added_by_id");

-- CreateIndex
CREATE INDEX "resources_removed_by_id_idx" ON "resources"("removed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_uploads_file_key_key" ON "resource_uploads"("file_key");

-- CreateIndex
CREATE INDEX "resource_uploads_owner_id_created_at_idx" ON "resource_uploads"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "resource_uploads_admin_id_created_at_idx" ON "resource_uploads"("admin_id", "created_at");

-- CreateIndex
CREATE INDEX "resource_uploads_created_at_idx" ON "resource_uploads"("created_at");

-- CreateIndex
CREATE INDEX "resource_downloads_resource_id_created_at_idx" ON "resource_downloads"("resource_id", "created_at");

-- CreateIndex
CREATE INDEX "resource_downloads_user_id_created_at_idx" ON "resource_downloads"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "resource_downloaders_resource_id_last_downloaded_at_idx" ON "resource_downloaders"("resource_id", "last_downloaded_at");

-- CreateIndex
CREATE INDEX "resource_downloaders_user_id_idx" ON "resource_downloaders"("user_id");

-- CreateIndex
CREATE INDEX "resource_reports_resource_id_status_idx" ON "resource_reports"("resource_id", "status");

-- CreateIndex
CREATE INDEX "resource_reports_status_created_at_idx" ON "resource_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "resource_reports_reporter_id_idx" ON "resource_reports"("reporter_id");

-- CreateIndex
CREATE INDEX "resource_reports_resolved_by_id_idx" ON "resource_reports"("resolved_by_id");

-- CreateIndex
CREATE INDEX "admin_notifications_administrator_id_created_at_idx" ON "admin_notifications"("administrator_id", "created_at");

-- CreateIndex
CREATE INDEX "admin_notifications_administrator_id_read_at_idx" ON "admin_notifications"("administrator_id", "read_at");

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "catalogue_exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "catalogue_profession_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_uploads" ADD CONSTRAINT "resource_uploads_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_uploads" ADD CONSTRAINT "resource_uploads_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_downloads" ADD CONSTRAINT "resource_downloads_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_downloads" ADD CONSTRAINT "resource_downloads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_downloaders" ADD CONSTRAINT "resource_downloaders_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_downloaders" ADD CONSTRAINT "resource_downloaders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_reports" ADD CONSTRAINT "resource_reports_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_reports" ADD CONSTRAINT "resource_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_reports" ADD CONSTRAINT "resource_reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_notifications" ADD CONSTRAINT "admin_notifications_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A resource is for one exam or for a whole category, never both and never neither.
ALTER TABLE "resources" ADD CONSTRAINT "resources_scope_check"
  CHECK (("exam_id" IS NULL) <> ("category_id" IS NULL));

-- One open report per person per resource.
CREATE UNIQUE INDEX "resource_reports_open_key" ON "resource_reports"("resource_id", "reporter_id")
  WHERE "status" = 'OPEN';

-- The bell's unread count.
CREATE INDEX "admin_notifications_unread_idx" ON "admin_notifications"("administrator_id")
  WHERE "read_at" IS NULL;
