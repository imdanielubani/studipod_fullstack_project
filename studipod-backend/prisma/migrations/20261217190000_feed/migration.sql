-- CreateEnum
CREATE TYPE "FeedPostKind" AS ENUM ('POST', 'REEL');

-- CreateEnum
CREATE TYPE "FeedPostCategory" AS ENUM ('QUESTION', 'NOTES', 'WIN', 'TIP');

-- CreateEnum
CREATE TYPE "FeedAudience" AS ENUM ('EVERYONE', 'EXAM');

-- CreateEnum
CREATE TYPE "FeedItemStatus" AS ENUM ('LIVE', 'HELD', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "FeedTargetType" AS ENUM ('POST', 'COMMENT', 'PHOTO');

-- CreateEnum
CREATE TYPE "FeedDecisionKind" AS ENUM ('REMOVE', 'REMOVE_AND_PAUSE', 'HIDE', 'DISMISS');

-- CreateEnum
CREATE TYPE "FeedActivityArea" AS ENUM ('POSTS', 'REELS', 'COMMENTS', 'PHOTOS', 'ACCESS');

-- CreateEnum
CREATE TYPE "FeedChallengePurpose" AS ENUM ('REMOVE', 'DECIDE', 'PAUSE', 'CHANGE_END');

-- CreateTable
CREATE TABLE "feed_posts" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "kind" "FeedPostKind" NOT NULL,
    "author_id" UUID NOT NULL,
    "category" "FeedPostCategory",
    "text" VARCHAR(5000) NOT NULL,
    "audience" "FeedAudience" NOT NULL DEFAULT 'EVERYONE',
    "exam_id" VARCHAR(120),
    "video_key" VARCHAR(255),
    "duration_seconds" SMALLINT,
    "status" "FeedItemStatus" NOT NULL DEFAULT 'LIVE',
    "comments_off" BOOLEAN NOT NULL DEFAULT false,
    "moderated_by_id" UUID,
    "moderated_at" TIMESTAMPTZ(3),
    "moderation_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_photos" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "post_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "file_key" VARCHAR(255) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "description" VARCHAR(500),
    "description_asked_at" TIMESTAMPTZ(3),
    "status" "FeedItemStatus" NOT NULL DEFAULT 'LIVE',
    "moderated_by_id" UUID,
    "moderated_at" TIMESTAMPTZ(3),
    "moderation_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_comments" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "post_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "text" VARCHAR(2000) NOT NULL,
    "status" "FeedItemStatus" NOT NULL DEFAULT 'LIVE',
    "moderated_by_id" UUID,
    "moderated_at" TIMESTAMPTZ(3),
    "moderation_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_reports" (
    "id" UUID NOT NULL,
    "target_type" "FeedTargetType" NOT NULL,
    "post_id" UUID,
    "comment_id" UUID,
    "photo_id" UUID,
    "reporter_id" UUID NOT NULL,
    "reason" VARCHAR(120) NOT NULL,
    "note" VARCHAR(500),
    "resolved_at" TIMESTAMPTZ(3),
    "decision_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_decisions" (
    "id" UUID NOT NULL,
    "target_type" "FeedTargetType" NOT NULL,
    "post_id" UUID,
    "comment_id" UUID,
    "photo_id" UUID,
    "kind" "FeedDecisionKind" NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "tell_author" BOOLEAN NOT NULL,
    "decided_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_posting_pauses" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "until" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "ended_at" TIMESTAMPTZ(3),
    "ended_by_id" UUID,
    "end_reason" VARCHAR(500),
    "expiry_logged_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_posting_pauses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_activity" (
    "id" UUID NOT NULL,
    "area" "FeedActivityArea" NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "target" VARCHAR(200) NOT NULL,
    "item_id" UUID,
    "person_id" UUID,
    "administrator_id" UUID,
    "reason" VARCHAR(500) NOT NULL,
    "detail" VARCHAR(160),
    "told" VARCHAR(160),
    "confirmed_with_code" BOOLEAN NOT NULL DEFAULT false,
    "history_word" VARCHAR(60),
    "history_detail" VARCHAR(700),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_challenges" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "purpose" "FeedChallengePurpose" NOT NULL,
    "payload" JSONB NOT NULL,
    "code_digest" VARCHAR(128) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_available_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_count" SMALLINT NOT NULL DEFAULT 0,
    "attempts_remaining" SMALLINT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "feed_posts_number_key" ON "feed_posts"("number");

-- CreateIndex
CREATE INDEX "feed_posts_kind_status_created_at_idx" ON "feed_posts"("kind", "status", "created_at");

-- CreateIndex
CREATE INDEX "feed_posts_author_id_created_at_idx" ON "feed_posts"("author_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "feed_photos_number_key" ON "feed_photos"("number");

-- CreateIndex
CREATE INDEX "feed_photos_post_id_position_idx" ON "feed_photos"("post_id", "position");

-- CreateIndex
CREATE INDEX "feed_photos_status_created_at_idx" ON "feed_photos"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "feed_comments_number_key" ON "feed_comments"("number");

-- CreateIndex
CREATE INDEX "feed_comments_post_id_created_at_idx" ON "feed_comments"("post_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_comments_author_id_created_at_idx" ON "feed_comments"("author_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_comments_status_created_at_idx" ON "feed_comments"("status", "created_at");

-- CreateIndex
CREATE INDEX "feed_reports_post_id_resolved_at_idx" ON "feed_reports"("post_id", "resolved_at");

-- CreateIndex
CREATE INDEX "feed_reports_comment_id_resolved_at_idx" ON "feed_reports"("comment_id", "resolved_at");

-- CreateIndex
CREATE INDEX "feed_reports_photo_id_resolved_at_idx" ON "feed_reports"("photo_id", "resolved_at");

-- CreateIndex
CREATE UNIQUE INDEX "feed_reports_reporter_id_post_id_key" ON "feed_reports"("reporter_id", "post_id");

-- CreateIndex
CREATE UNIQUE INDEX "feed_reports_reporter_id_comment_id_key" ON "feed_reports"("reporter_id", "comment_id");

-- CreateIndex
CREATE UNIQUE INDEX "feed_reports_reporter_id_photo_id_key" ON "feed_reports"("reporter_id", "photo_id");

-- CreateIndex
CREATE INDEX "feed_decisions_post_id_created_at_idx" ON "feed_decisions"("post_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_decisions_comment_id_created_at_idx" ON "feed_decisions"("comment_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_decisions_photo_id_created_at_idx" ON "feed_decisions"("photo_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_posting_pauses_user_id_until_idx" ON "feed_posting_pauses"("user_id", "until");

-- CreateIndex
CREATE INDEX "feed_posting_pauses_until_idx" ON "feed_posting_pauses"("until");

-- CreateIndex
CREATE INDEX "feed_activity_created_at_idx" ON "feed_activity"("created_at");

-- CreateIndex
CREATE INDEX "feed_activity_area_created_at_idx" ON "feed_activity"("area", "created_at");

-- CreateIndex
CREATE INDEX "feed_activity_item_id_created_at_idx" ON "feed_activity"("item_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_activity_administrator_id_created_at_idx" ON "feed_activity"("administrator_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_challenges_administrator_id_consumed_at_idx" ON "feed_challenges"("administrator_id", "consumed_at");

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "catalogue_exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_photos" ADD CONSTRAINT "feed_photos_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_photos" ADD CONSTRAINT "feed_photos_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_comments" ADD CONSTRAINT "feed_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_comments" ADD CONSTRAINT "feed_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_comments" ADD CONSTRAINT "feed_comments_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "feed_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "feed_photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "feed_decisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_decisions" ADD CONSTRAINT "feed_decisions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_decisions" ADD CONSTRAINT "feed_decisions_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "feed_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_decisions" ADD CONSTRAINT "feed_decisions_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "feed_photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_decisions" ADD CONSTRAINT "feed_decisions_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posting_pauses" ADD CONSTRAINT "feed_posting_pauses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posting_pauses" ADD CONSTRAINT "feed_posting_pauses_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posting_pauses" ADD CONSTRAINT "feed_posting_pauses_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_activity" ADD CONSTRAINT "feed_activity_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_activity" ADD CONSTRAINT "feed_activity_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_challenges" ADD CONSTRAINT "feed_challenges_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Each report and decision points at exactly the item its target type names.
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_one_target" CHECK (
  ("target_type" = 'POST' AND "post_id" IS NOT NULL AND "comment_id" IS NULL AND "photo_id" IS NULL)
  OR ("target_type" = 'COMMENT' AND "comment_id" IS NOT NULL AND "post_id" IS NULL AND "photo_id" IS NULL)
  OR ("target_type" = 'PHOTO' AND "photo_id" IS NOT NULL AND "post_id" IS NULL AND "comment_id" IS NULL)
);

ALTER TABLE "feed_decisions" ADD CONSTRAINT "feed_decisions_one_target" CHECK (
  ("target_type" = 'POST' AND "post_id" IS NOT NULL AND "comment_id" IS NULL AND "photo_id" IS NULL)
  OR ("target_type" = 'COMMENT' AND "comment_id" IS NOT NULL AND "post_id" IS NULL AND "photo_id" IS NULL)
  OR ("target_type" = 'PHOTO' AND "photo_id" IS NOT NULL AND "post_id" IS NULL AND "comment_id" IS NULL)
);

-- A pause ends after it starts.
ALTER TABLE "feed_posting_pauses" ADD CONSTRAINT "feed_posting_pauses_until_after_start" CHECK ("until" > "starts_at");
