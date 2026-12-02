/*
  Warnings:

  - You are about to drop the `exam_requests` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `profession_requests` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "CatalogueStatus" AS ENUM ('LIVE', 'HIDDEN');

-- CreateEnum
CREATE TYPE "CatalogueRequestType" AS ENUM ('EXAM', 'PROFESSION');

-- AlterEnum
ALTER TYPE "CatalogueRequestStatus" ADD VALUE 'MATCHED';

-- DropForeignKey
ALTER TABLE "exam_requests" DROP CONSTRAINT "exam_requests_user_id_fkey";

-- DropForeignKey
ALTER TABLE "profession_requests" DROP CONSTRAINT "profession_requests_user_id_fkey";

-- DropTable
DROP TABLE "exam_requests";

-- DropTable
DROP TABLE "profession_requests";

-- CreateTable
CREATE TABLE "catalogue_exams" (
    "id" VARCHAR(120) NOT NULL,
    "name" CITEXT NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'LIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogue_profession_groups" (
    "id" VARCHAR(60) NOT NULL,
    "name" CITEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_profession_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogue_professions" (
    "id" VARCHAR(80) NOT NULL,
    "name" CITEXT NOT NULL,
    "group_id" VARCHAR(60) NOT NULL,
    "popular" BOOLEAN NOT NULL DEFAULT false,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'LIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_professions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogue_education_levels" (
    "id" VARCHAR(60) NOT NULL,
    "name" CITEXT NOT NULL,
    "short_name" VARCHAR(80) NOT NULL,
    "hint" VARCHAR(120),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'LIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_education_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogue_languages" (
    "code" VARCHAR(8) NOT NULL,
    "name" CITEXT NOT NULL,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'LIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_languages_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "catalogue_country_settings" (
    "code" CHAR(2) NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "region_kind" VARCHAR(10) NOT NULL DEFAULT 'region',
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_country_settings_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "catalogue_regions" (
    "id" UUID NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" CITEXT NOT NULL,
    "timezones" JSONB NOT NULL,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'LIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogue_requests" (
    "id" UUID NOT NULL,
    "type" "CatalogueRequestType" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "group_key" VARCHAR(200) NOT NULL,
    "country_code" CHAR(2),
    "status" "CatalogueRequestStatus" NOT NULL DEFAULT 'PENDING',
    "asked_count" INTEGER NOT NULL DEFAULT 0,
    "first_asked_at" TIMESTAMPTZ(3) NOT NULL,
    "last_asked_at" TIMESTAMPTZ(3) NOT NULL,
    "resolved_at" TIMESTAMPTZ(3),
    "resolved_by_id" UUID,
    "result_id" VARCHAR(120),
    "result_name" VARCHAR(120),
    "decline_reason" VARCHAR(40),
    "decline_message" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "catalogue_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogue_request_askers" (
    "request_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "details" VARCHAR(500) NOT NULL DEFAULT '',
    "asked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "catalogue_request_askers_pkey" PRIMARY KEY ("request_id","user_id")
);

-- CreateIndex
CREATE INDEX "catalogue_exams_country_code_status_idx" ON "catalogue_exams"("country_code", "status");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_exams_country_code_name_key" ON "catalogue_exams"("country_code", "name");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_profession_groups_name_key" ON "catalogue_profession_groups"("name");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_professions_name_key" ON "catalogue_professions"("name");

-- CreateIndex
CREATE INDEX "catalogue_professions_status_popular_idx" ON "catalogue_professions"("status", "popular");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_education_levels_name_key" ON "catalogue_education_levels"("name");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_languages_name_key" ON "catalogue_languages"("name");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_regions_country_code_slug_key" ON "catalogue_regions"("country_code", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_regions_country_code_name_key" ON "catalogue_regions"("country_code", "name");

-- CreateIndex
CREATE UNIQUE INDEX "catalogue_requests_group_key_key" ON "catalogue_requests"("group_key");

-- CreateIndex
CREATE INDEX "catalogue_requests_status_last_asked_at_idx" ON "catalogue_requests"("status", "last_asked_at");

-- CreateIndex
CREATE INDEX "catalogue_request_askers_user_id_idx" ON "catalogue_request_askers"("user_id");

-- AddForeignKey
ALTER TABLE "catalogue_exams" ADD CONSTRAINT "catalogue_exams_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogue_professions" ADD CONSTRAINT "catalogue_professions_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "catalogue_profession_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogue_professions" ADD CONSTRAINT "catalogue_professions_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogue_requests" ADD CONSTRAINT "catalogue_requests_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogue_request_askers" ADD CONSTRAINT "catalogue_request_askers_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "catalogue_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogue_request_askers" ADD CONSTRAINT "catalogue_request_askers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
