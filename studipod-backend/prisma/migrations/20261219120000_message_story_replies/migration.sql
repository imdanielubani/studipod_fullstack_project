-- A direct message can reply to a study partner's story. No foreign key: the message stays
-- when the story runs out or is deleted, and shows the story is no longer available.
ALTER TABLE "messages" ADD COLUMN "story_id" UUID;

CREATE INDEX "messages_story_id_idx" ON "messages"("story_id");
