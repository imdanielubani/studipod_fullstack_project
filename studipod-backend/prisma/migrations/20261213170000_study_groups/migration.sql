-- Study groups: groups with members, roles and invitations, each owning one conversation in
-- Messages. A conversation is now either one-to-one (user A and B) or a group's chat.

-- CreateEnum
CREATE TYPE "StudyGroupVisibility" AS ENUM ('OPEN', 'INVITE_ONLY');

-- CreateEnum
CREATE TYPE "StudyGroupStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "GroupMemberRole" AS ENUM ('OWNER', 'MODERATOR', 'MEMBER');

-- CreateEnum
CREATE TYPE "GroupInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StudyGroupEventKind" AS ENUM ('CREATED', 'UPDATED', 'SUSPENDED', 'RESTORED', 'DELETED', 'OWNERSHIP_TRANSFERRED', 'MEMBER_REMOVED');

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "group_id" UUID,
ALTER COLUMN "user_a_id" DROP NOT NULL,
ALTER COLUMN "user_b_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "study_groups" (
    "id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(500),
    "exam_id" VARCHAR(120),
    "visibility" "StudyGroupVisibility" NOT NULL,
    "status" "StudyGroupStatus" NOT NULL DEFAULT 'ACTIVE',
    "member_limit" INTEGER NOT NULL DEFAULT 50,
    "created_by_id" UUID,
    "suspended_at" TIMESTAMPTZ(3),
    "suspension_reason" VARCHAR(1000),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "study_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_members" (
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "GroupMemberRole" NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_members_pkey" PRIMARY KEY ("group_id","user_id")
);

-- CreateTable
CREATE TABLE "group_invitations" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "invitee_id" UUID NOT NULL,
    "inviter_id" UUID,
    "status" "GroupInvitationStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(3),

    CONSTRAINT "group_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_group_events" (
    "id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "kind" "StudyGroupEventKind" NOT NULL,
    "actor_id" UUID,
    "administrator_id" UUID,
    "subject_id" UUID,
    "reason" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_group_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "study_groups_status_visibility_exam_id_idx" ON "study_groups"("status", "visibility", "exam_id");

-- CreateIndex
CREATE INDEX "study_groups_created_by_id_idx" ON "study_groups"("created_by_id");

-- CreateIndex
CREATE INDEX "study_groups_exam_id_idx" ON "study_groups"("exam_id");

-- CreateIndex
CREATE INDEX "study_groups_created_at_idx" ON "study_groups"("created_at");

-- CreateIndex
CREATE INDEX "group_members_user_id_idx" ON "group_members"("user_id");

-- CreateIndex
CREATE INDEX "group_invitations_invitee_id_status_idx" ON "group_invitations"("invitee_id", "status");

-- CreateIndex
CREATE INDEX "group_invitations_group_id_status_idx" ON "group_invitations"("group_id", "status");

-- CreateIndex
CREATE INDEX "group_invitations_inviter_id_idx" ON "group_invitations"("inviter_id");

-- CreateIndex
CREATE INDEX "study_group_events_group_id_created_at_idx" ON "study_group_events"("group_id", "created_at");

-- CreateIndex
CREATE INDEX "study_group_events_actor_id_idx" ON "study_group_events"("actor_id");

-- CreateIndex
CREATE INDEX "study_group_events_administrator_id_idx" ON "study_group_events"("administrator_id");

-- CreateIndex
CREATE INDEX "study_group_events_subject_id_idx" ON "study_group_events"("subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_group_id_key" ON "conversations"("group_id");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_groups" ADD CONSTRAINT "study_groups_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "catalogue_exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_groups" ADD CONSTRAINT "study_groups_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_invitations" ADD CONSTRAINT "group_invitations_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_invitations" ADD CONSTRAINT "group_invitations_invitee_id_fkey" FOREIGN KEY ("invitee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_invitations" ADD CONSTRAINT "group_invitations_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_events" ADD CONSTRAINT "study_group_events_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "study_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_events" ADD CONSTRAINT "study_group_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_events" ADD CONSTRAINT "study_group_events_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_group_events" ADD CONSTRAINT "study_group_events_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A conversation is one-to-one (both people, no group) or a group's chat (no pair).
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_kind_check" CHECK (
  ("group_id" IS NULL AND "user_a_id" IS NOT NULL AND "user_b_id" IS NOT NULL)
  OR ("group_id" IS NOT NULL AND "user_a_id" IS NULL AND "user_b_id" IS NULL)
);

-- Exactly one owner per group (the app swaps owners inside one transaction).
CREATE UNIQUE INDEX "group_members_one_owner_key" ON "group_members" ("group_id") WHERE "role" = 'OWNER';

-- One pending invitation per person per group.
CREATE UNIQUE INDEX "group_invitations_pending_key" ON "group_invitations" ("group_id", "invitee_id") WHERE "status" = 'PENDING';

ALTER TABLE "study_groups" ADD CONSTRAINT "study_groups_name_length_check" CHECK (char_length(btrim("name")) BETWEEN 3 AND 60);
ALTER TABLE "study_groups" ADD CONSTRAINT "study_groups_member_limit_check" CHECK ("member_limit" > 0);
