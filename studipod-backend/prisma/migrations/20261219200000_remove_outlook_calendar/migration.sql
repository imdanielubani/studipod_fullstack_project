-- Calendars: Google Calendar only. Outlook connections and the events written through them
-- are removed, then "CalendarProvider" is recreated without MICROSOFT (Postgres can't drop a
-- value from an enum).

BEGIN;

-- DeleteRows
DELETE FROM "calendar_events"
WHERE "connection_id" IN (
    SELECT "id" FROM "calendar_connections" WHERE "provider"::text = 'MICROSOFT'
);
DELETE FROM "calendar_connections" WHERE "provider"::text = 'MICROSOFT';

-- AlterEnum
CREATE TYPE "CalendarProvider_new" AS ENUM ('GOOGLE');
ALTER TABLE "calendar_connections" ALTER COLUMN "provider" TYPE "CalendarProvider_new" USING ("provider"::text::"CalendarProvider_new");
ALTER TYPE "CalendarProvider" RENAME TO "CalendarProvider_old";
ALTER TYPE "CalendarProvider_new" RENAME TO "CalendarProvider";
DROP TYPE "CalendarProvider_old";

COMMIT;
