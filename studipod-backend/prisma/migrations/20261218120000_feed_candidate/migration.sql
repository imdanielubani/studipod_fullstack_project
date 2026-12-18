-- CreateEnum
CREATE TYPE "FeedMediaKind" AS ENUM ('PHOTO', 'VIDEO');

-- CreateEnum
CREATE TYPE "FeedDismissalKind" AS ENUM ('HIDE', 'NOT_INTERESTED');

-- AlterEnum
ALTER TYPE "FeedAudience" ADD VALUE 'PARTNERS';

-- AlterTable
ALTER TABLE "feed_posts" ADD COLUMN     "aspect" VARCHAR(10) NOT NULL DEFAULT 'original',
ADD COLUMN     "edited_at" TIMESTAMPTZ(3),
ADD COLUMN     "poster_key" VARCHAR(255),
ADD COLUMN     "published_at" TIMESTAMPTZ(3),
ADD COLUMN     "share_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "trim_end_ms" INTEGER,
ADD COLUMN     "trim_start_ms" INTEGER,
ADD COLUMN     "video_content_type" VARCHAR(60);

-- AlterTable
ALTER TABLE "feed_photos" ADD COLUMN     "content_type" VARCHAR(60),
ADD COLUMN     "duration_seconds" SMALLINT,
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "kind" "FeedMediaKind" NOT NULL DEFAULT 'PHOTO',
ADD COLUMN     "poster_key" VARCHAR(255),
ADD COLUMN     "width" INTEGER;

-- AlterTable
ALTER TABLE "feed_comments" ADD COLUMN     "parent_id" UUID;

-- CreateTable
CREATE TABLE "feed_post_exams" (
    "post_id" UUID NOT NULL,
    "exam_id" VARCHAR(120) NOT NULL,

    CONSTRAINT "feed_post_exams_pkey" PRIMARY KEY ("post_id","exam_id")
);

-- CreateTable
CREATE TABLE "feed_uploads" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "kind" "FeedMediaKind" NOT NULL,
    "file_key" VARCHAR(255) NOT NULL,
    "content_type" VARCHAR(60) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "poster_key" VARCHAR(255),
    "duration_seconds" SMALLINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_likes" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_likes_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "feed_comment_likes" (
    "comment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_comment_likes_pkey" PRIMARY KEY ("comment_id","user_id")
);

-- CreateTable
CREATE TABLE "feed_saves" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_saves_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "feed_dismissals" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "FeedDismissalKind" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_dismissals_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "feed_mutes" (
    "user_id" UUID NOT NULL,
    "muted_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_mutes_pkey" PRIMARY KEY ("user_id","muted_id")
);

-- CreateTable
CREATE TABLE "feed_unfollows" (
    "user_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_unfollows_pkey" PRIMARY KEY ("user_id","partner_id")
);

-- CreateTable
CREATE TABLE "feed_reel_views" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_reel_views_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateIndex
CREATE INDEX "feed_post_exams_exam_id_idx" ON "feed_post_exams"("exam_id");

-- CreateIndex
CREATE INDEX "feed_uploads_owner_id_created_at_idx" ON "feed_uploads"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_uploads_created_at_idx" ON "feed_uploads"("created_at");

-- CreateIndex
CREATE INDEX "feed_likes_user_id_idx" ON "feed_likes"("user_id");

-- CreateIndex
CREATE INDEX "feed_likes_post_id_created_at_idx" ON "feed_likes"("post_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_comment_likes_user_id_idx" ON "feed_comment_likes"("user_id");

-- CreateIndex
CREATE INDEX "feed_saves_user_id_created_at_idx" ON "feed_saves"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_dismissals_user_id_idx" ON "feed_dismissals"("user_id");

-- CreateIndex
CREATE INDEX "feed_mutes_muted_id_idx" ON "feed_mutes"("muted_id");

-- CreateIndex
CREATE INDEX "feed_unfollows_partner_id_idx" ON "feed_unfollows"("partner_id");

-- CreateIndex
CREATE INDEX "feed_reel_views_user_id_idx" ON "feed_reel_views"("user_id");

-- CreateIndex
CREATE INDEX "feed_posts_status_published_at_idx" ON "feed_posts"("status", "published_at");

-- CreateIndex
CREATE INDEX "feed_comments_parent_id_created_at_idx" ON "feed_comments"("parent_id", "created_at");

-- AddForeignKey
ALTER TABLE "feed_post_exams" ADD CONSTRAINT "feed_post_exams_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_post_exams" ADD CONSTRAINT "feed_post_exams_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "catalogue_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_uploads" ADD CONSTRAINT "feed_uploads_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_likes" ADD CONSTRAINT "feed_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_likes" ADD CONSTRAINT "feed_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_comment_likes" ADD CONSTRAINT "feed_comment_likes_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "feed_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_comment_likes" ADD CONSTRAINT "feed_comment_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_saves" ADD CONSTRAINT "feed_saves_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_saves" ADD CONSTRAINT "feed_saves_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_dismissals" ADD CONSTRAINT "feed_dismissals_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_dismissals" ADD CONSTRAINT "feed_dismissals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_mutes" ADD CONSTRAINT "feed_mutes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_mutes" ADD CONSTRAINT "feed_mutes_muted_id_fkey" FOREIGN KEY ("muted_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_unfollows" ADD CONSTRAINT "feed_unfollows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_unfollows" ADD CONSTRAINT "feed_unfollows_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reel_views" ADD CONSTRAINT "feed_reel_views_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_reel_views" ADD CONSTRAINT "feed_reel_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_comments" ADD CONSTRAINT "feed_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "feed_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: items already live were published when they were posted, and a post shared with
-- one exam lists that exam.
UPDATE "feed_posts" SET "published_at" = "created_at" WHERE "status" <> 'HELD';
INSERT INTO "feed_post_exams" ("post_id", "exam_id")
SELECT "id", "exam_id" FROM "feed_posts" WHERE "exam_id" IS NOT NULL
ON CONFLICT DO NOTHING;

-- A Feed post or reel sent to a chat (no foreign key: deleted posts show as unavailable).
ALTER TABLE "messages" ADD COLUMN "shared_post_id" UUID;
CREATE INDEX "messages_shared_post_id_idx" ON "messages"("shared_post_id");

-- A candidate's profile sent to a chat (no foreign key: closed accounts show as unavailable).
ALTER TABLE "messages" ADD COLUMN "shared_profile_id" UUID;
CREATE INDEX "messages_shared_profile_id_idx" ON "messages"("shared_profile_id");
