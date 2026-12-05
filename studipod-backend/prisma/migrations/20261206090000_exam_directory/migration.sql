-- Exam directory: each exam gets a category (a profession group), the body that sets it, a
-- summary, an about text, the subjects it covers and the months it is usually sat; exam
-- requests remember the category the candidate asked under. The seeded exams are filled in
-- by 20261206090100_exam_directory_seed.

-- AlterTable
ALTER TABLE "catalogue_exams" ADD COLUMN     "about" VARCHAR(1000) NOT NULL DEFAULT '',
ADD COLUMN     "covers" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "group_id" VARCHAR(60),
ADD COLUMN     "organisation" VARCHAR(120) NOT NULL DEFAULT '',
ADD COLUMN     "summary" VARCHAR(160) NOT NULL DEFAULT '',
ADD COLUMN     "usual_months" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "catalogue_requests" ADD COLUMN     "group_id" VARCHAR(60);

-- CreateIndex
CREATE INDEX "catalogue_exams_group_id_idx" ON "catalogue_exams"("group_id");

-- AddForeignKey
ALTER TABLE "catalogue_exams" ADD CONSTRAINT "catalogue_exams_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "catalogue_profession_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogue_requests" ADD CONSTRAINT "catalogue_requests_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "catalogue_profession_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
