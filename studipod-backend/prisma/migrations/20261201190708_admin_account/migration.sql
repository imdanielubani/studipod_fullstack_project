-- AlterTable
ALTER TABLE "administrators" ADD COLUMN     "display_name" VARCHAR(60),
ADD COLUMN     "job_title" VARCHAR(80),
ADD COLUMN     "phone" VARCHAR(32),
ADD COLUMN     "time_zone" VARCHAR(64) NOT NULL DEFAULT 'Africa/Lagos';

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "location" VARCHAR(120);

-- CreateTable
CREATE TABLE "admin_sign_in_reports" (
    "id" UUID NOT NULL,
    "audit_log_id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "reported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_sign_in_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_sign_in_reports_audit_log_id_key" ON "admin_sign_in_reports"("audit_log_id");

-- CreateIndex
CREATE INDEX "admin_sign_in_reports_administrator_id_idx" ON "admin_sign_in_reports"("administrator_id");

-- AddForeignKey
ALTER TABLE "admin_sign_in_reports" ADD CONSTRAINT "admin_sign_in_reports_audit_log_id_fkey" FOREIGN KEY ("audit_log_id") REFERENCES "audit_logs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_sign_in_reports" ADD CONSTRAINT "admin_sign_in_reports_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;
