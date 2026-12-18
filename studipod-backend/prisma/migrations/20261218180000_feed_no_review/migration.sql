-- Posts and reels go live as soon as they are shared: no administrator approves first posts.

-- Publish everything that was waiting. Its 24 hours in the feed start now, as approval did.
UPDATE "feed_posts" SET "status" = 'LIVE', "published_at" = CURRENT_TIMESTAMP WHERE "status" = 'HELD';
UPDATE "feed_photos" SET "status" = 'LIVE' WHERE "status" = 'HELD';

-- First posts that were declined never had a time they went live: use when they were shared.
UPDATE "feed_posts" SET "published_at" = "created_at" WHERE "published_at" IS NULL;

-- FeedItemStatus loses HELD. Postgres can't drop an enum value, so the type is made again.
ALTER TYPE "FeedItemStatus" RENAME TO "FeedItemStatus_old";
CREATE TYPE "FeedItemStatus" AS ENUM ('LIVE', 'HIDDEN', 'REMOVED');

ALTER TABLE "feed_posts" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "feed_posts" ALTER COLUMN "status" TYPE "FeedItemStatus" USING ("status"::text::"FeedItemStatus");
ALTER TABLE "feed_posts" ALTER COLUMN "status" SET DEFAULT 'LIVE';

ALTER TABLE "feed_photos" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "feed_photos" ALTER COLUMN "status" TYPE "FeedItemStatus" USING ("status"::text::"FeedItemStatus");
ALTER TABLE "feed_photos" ALTER COLUMN "status" SET DEFAULT 'LIVE';

ALTER TABLE "feed_comments" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "feed_comments" ALTER COLUMN "status" TYPE "FeedItemStatus" USING ("status"::text::"FeedItemStatus");
ALTER TABLE "feed_comments" ALTER COLUMN "status" SET DEFAULT 'LIVE';

DROP TYPE "FeedItemStatus_old";

-- The feed.review permission is gone; deleting it takes it out of every role (cascade).
DELETE FROM "permissions" WHERE "key" = 'feed.review';

-- The "first post approved" and "first post declined" notices are gone: their edited wording,
-- and the in-app notices already sent (the inbox can't show them any more).
DELETE FROM "notification_templates" WHERE "key" IN ('feed.approved', 'feed.declined');
DELETE FROM "notifications" WHERE "type" IN ('feed.approved', 'feed.declined');
