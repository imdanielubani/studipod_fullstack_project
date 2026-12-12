-- Messages: online status and last seen, with a setting to hide them.
ALTER TABLE "users" ADD COLUMN "show_online_status" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "users" ADD COLUMN "last_seen_at" TIMESTAMPTZ(3);
