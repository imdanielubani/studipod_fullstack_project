-- Settings › Notifications: which session reminders a person keeps, and a daily or weekly
-- digest for study group update emails.

ALTER TABLE "notification_settings"
  ADD COLUMN "reminders_off" VARCHAR(10)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(10)[],
  ADD COLUMN "group_digest" VARCHAR(10) NOT NULL DEFAULT 'instant';

-- Group update emails held for a digest (ids only).
CREATE TABLE "group_digest_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "ref" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_digest_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "group_digest_items_user_id_created_at_idx" ON "group_digest_items"("user_id", "created_at");

ALTER TABLE "group_digest_items" ADD CONSTRAINT "group_digest_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
