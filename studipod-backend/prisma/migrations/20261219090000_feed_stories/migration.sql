-- Stories: one photo or short video a candidate shares with their study partners for 24
-- hours. Partners see them in the circles at the top of the Feed and on the profile; nothing
-- is approved first. Candidates report a story, and Feed Moderators dismiss the reports,
-- remove it or restore it.

-- New enum values.
ALTER TYPE "FeedTargetType" ADD VALUE 'STORY';
ALTER TYPE "FeedActivityArea" ADD VALUE 'STORIES';

-- CreateEnum
CREATE TYPE "FeedStoryStatus" AS ENUM ('LIVE', 'REMOVED');

-- CreateTable
CREATE TABLE "feed_stories" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "owner_id" UUID NOT NULL,
    "kind" "FeedMediaKind" NOT NULL,
    "file_key" VARCHAR(255) NOT NULL,
    "content_type" VARCHAR(60) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "poster_key" VARCHAR(255),
    "duration_seconds" SMALLINT,
    "text" VARCHAR(200),
    "status" "FeedStoryStatus" NOT NULL DEFAULT 'LIVE',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "moderated_by_id" UUID,
    "moderated_at" TIMESTAMPTZ(3),
    "moderation_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_stories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_story_views" (
    "story_id" UUID NOT NULL,
    "viewer_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_story_views_pkey" PRIMARY KEY ("story_id","viewer_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "feed_stories_number_key" ON "feed_stories"("number");
CREATE INDEX "feed_stories_owner_id_expires_at_idx" ON "feed_stories"("owner_id", "expires_at");
CREATE INDEX "feed_stories_expires_at_idx" ON "feed_stories"("expires_at");
CREATE INDEX "feed_stories_status_created_at_idx" ON "feed_stories"("status", "created_at");
CREATE INDEX "feed_story_views_viewer_id_idx" ON "feed_story_views"("viewer_id");
CREATE INDEX "feed_story_views_story_id_created_at_idx" ON "feed_story_views"("story_id", "created_at");

-- AddForeignKey
ALTER TABLE "feed_stories" ADD CONSTRAINT "feed_stories_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "feed_stories" ADD CONSTRAINT "feed_stories_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "feed_story_views" ADD CONSTRAINT "feed_story_views_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "feed_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "feed_story_views" ADD CONSTRAINT "feed_story_views_viewer_id_fkey" FOREIGN KEY ("viewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reports on a story.
ALTER TABLE "feed_reports" ADD COLUMN "story_id" UUID;

CREATE UNIQUE INDEX "feed_reports_reporter_id_story_id_key" ON "feed_reports"("reporter_id", "story_id");
CREATE INDEX "feed_reports_story_id_resolved_at_idx" ON "feed_reports"("story_id", "resolved_at");

ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "feed_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
