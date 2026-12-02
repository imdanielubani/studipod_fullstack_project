-- CreateEnum
CREATE TYPE "CatalogueRequestStatus" AS ENUM ('PENDING', 'ADDED', 'DECLINED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "photo_key" VARCHAR(255);

-- CreateTable
CREATE TABLE "candidate_onboarding" (
    "user_id" UUID NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "completed_steps" TEXT[],
    "answered_steps" TEXT[],
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "candidate_onboarding_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "profession_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "status" "CatalogueRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profession_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "country_code" CHAR(2) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "details" VARCHAR(500) NOT NULL DEFAULT '',
    "status" "CatalogueRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "profession_requests_status_created_at_idx" ON "profession_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "exam_requests_status_created_at_idx" ON "exam_requests"("status", "created_at");

-- AddForeignKey
ALTER TABLE "candidate_onboarding" ADD CONSTRAINT "candidate_onboarding_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profession_requests" ADD CONSTRAINT "profession_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_requests" ADD CONSTRAINT "exam_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
