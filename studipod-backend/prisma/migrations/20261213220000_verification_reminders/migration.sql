-- Reminders to verify the email: how many were sent (0, 1 or 2) and when the last one went.
-- The worker claims each reminder with a conditional update on these columns.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "verify_reminded_at" TIMESTAMPTZ(3),
ADD COLUMN     "verify_reminders" SMALLINT NOT NULL DEFAULT 0;
