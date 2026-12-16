-- AlterEnum
ALTER TYPE "UserReportReason" ADD VALUE 'BLOCKED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ModerationEventKind" ADD VALUE 'BLOCK_ADDED';
ALTER TYPE "ModerationEventKind" ADD VALUE 'REPEATED_BLOCKS';

-- AlterTable
ALTER TABLE "moderation_cases" ADD COLUMN     "repeated_blocks_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "moderation_block_signals" (
    "id" UUID NOT NULL,
    "case_id" UUID,
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "source" "UserBlockSource" NOT NULL,
    "context" VARCHAR(40),
    "conversation_id" UUID,
    "group_id" UUID,
    "with_report" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unblocked_at" TIMESTAMPTZ(3),

    CONSTRAINT "moderation_block_signals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_block_signals_case_id_idx" ON "moderation_block_signals"("case_id");

-- CreateIndex
CREATE INDEX "moderation_block_signals_blocked_id_created_at_idx" ON "moderation_block_signals"("blocked_id", "created_at");

-- CreateIndex
CREATE INDEX "moderation_block_signals_blocker_id_blocked_id_idx" ON "moderation_block_signals"("blocker_id", "blocked_id");

-- CreateIndex
CREATE INDEX "moderation_block_signals_conversation_id_idx" ON "moderation_block_signals"("conversation_id");

-- CreateIndex
CREATE INDEX "moderation_block_signals_group_id_idx" ON "moderation_block_signals"("group_id");

-- AddForeignKey
ALTER TABLE "moderation_block_signals" ADD CONSTRAINT "moderation_block_signals_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_block_signals" ADD CONSTRAINT "moderation_block_signals_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_block_signals" ADD CONSTRAINT "moderation_block_signals_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_block_signals" ADD CONSTRAINT "moderation_block_signals_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_block_signals" ADD CONSTRAINT "moderation_block_signals_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

