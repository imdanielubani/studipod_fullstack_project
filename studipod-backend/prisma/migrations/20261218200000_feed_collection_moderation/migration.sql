-- Moderating profile collections: candidates report a collection (for its title), and Feed
-- Moderators dismiss the reports, rename it, remove it or restore it. Nothing is approved
-- first: collections show at once and moderation only acts on reports.

-- New enum values.
ALTER TYPE "FeedTargetType" ADD VALUE 'COLLECTION';
ALTER TYPE "FeedActivityArea" ADD VALUE 'COLLECTIONS';

-- CreateEnum
CREATE TYPE "FeedCollectionStatus" AS ENUM ('LIVE', 'REMOVED');

-- Collections get a number (COLLECTION-42), a status and who moderated them last.
ALTER TABLE "feed_collections"
    ADD COLUMN "number" SERIAL NOT NULL,
    ADD COLUMN "status" "FeedCollectionStatus" NOT NULL DEFAULT 'LIVE',
    ADD COLUMN "moderated_by_id" UUID,
    ADD COLUMN "moderated_at" TIMESTAMPTZ(3),
    ADD COLUMN "moderation_reason" VARCHAR(500);

CREATE UNIQUE INDEX "feed_collections_number_key" ON "feed_collections"("number");
CREATE INDEX "feed_collections_status_created_at_idx" ON "feed_collections"("status", "created_at");

ALTER TABLE "feed_collections" ADD CONSTRAINT "feed_collections_moderated_by_id_fkey" FOREIGN KEY ("moderated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Titles stay unique per owner among live collections only: a removed collection doesn't
-- hold its name (Prisma can't declare a partial index).
DROP INDEX "feed_collections_owner_id_title_key";
CREATE UNIQUE INDEX "feed_collections_owner_live_title_key" ON "feed_collections"("owner_id", "title") WHERE "status" = 'LIVE';

-- Reports on a collection.
ALTER TABLE "feed_reports" ADD COLUMN "collection_id" UUID;

CREATE UNIQUE INDEX "feed_reports_reporter_id_collection_id_key" ON "feed_reports"("reporter_id", "collection_id");
CREATE INDEX "feed_reports_collection_id_resolved_at_idx" ON "feed_reports"("collection_id", "resolved_at");

ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "feed_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
