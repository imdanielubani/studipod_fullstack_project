-- A report names exactly one thing: now a story too. Kept apart from
-- 20261219090000_feed_stories because Postgres can't use the new STORY value in the
-- transaction that added it.

ALTER TABLE "feed_reports" DROP CONSTRAINT "feed_reports_one_target";
ALTER TABLE "feed_reports" ADD CONSTRAINT "feed_reports_one_target" CHECK (
  ("target_type" = 'POST' AND "post_id" IS NOT NULL AND "comment_id" IS NULL AND "photo_id" IS NULL AND "collection_id" IS NULL AND "story_id" IS NULL)
  OR ("target_type" = 'COMMENT' AND "comment_id" IS NOT NULL AND "post_id" IS NULL AND "photo_id" IS NULL AND "collection_id" IS NULL AND "story_id" IS NULL)
  OR ("target_type" = 'PHOTO' AND "photo_id" IS NOT NULL AND "post_id" IS NULL AND "comment_id" IS NULL AND "collection_id" IS NULL AND "story_id" IS NULL)
  OR ("target_type" = 'COLLECTION' AND "collection_id" IS NOT NULL AND "post_id" IS NULL AND "comment_id" IS NULL AND "photo_id" IS NULL AND "story_id" IS NULL)
  OR ("target_type" = 'STORY' AND "story_id" IS NOT NULL AND "post_id" IS NULL AND "comment_id" IS NULL AND "photo_id" IS NULL AND "collection_id" IS NULL)
);
