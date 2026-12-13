-- CreateTable
CREATE TABLE "group_removals" (
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "removed_by_id" UUID,
    "administrator_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_removals_pkey" PRIMARY KEY ("group_id","user_id")
);

-- CreateIndex
CREATE INDEX "group_removals_user_id_idx" ON "group_removals"("user_id");

-- CreateIndex
CREATE INDEX "group_removals_removed_by_id_idx" ON "group_removals"("removed_by_id");

-- CreateIndex
CREATE INDEX "group_removals_administrator_id_idx" ON "group_removals"("administrator_id");

-- AddForeignKey
ALTER TABLE "group_removals" ADD CONSTRAINT "group_removals_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_removals" ADD CONSTRAINT "group_removals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_removals" ADD CONSTRAINT "group_removals_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_removals" ADD CONSTRAINT "group_removals_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

