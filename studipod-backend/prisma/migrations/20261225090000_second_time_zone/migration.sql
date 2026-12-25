-- Calendar: the optional second timezone shown beside your own (an IANA name such as
-- "America/New_York"), saved with the account so every device shows the same one.

-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN "second_time_zone" VARCHAR(64);
