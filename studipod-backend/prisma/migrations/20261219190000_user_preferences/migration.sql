-- Settings › Language & region saved to the account: app language, 12- or 24-hour clock,
-- date format and the first day of the week. No row means the defaults.

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL DEFAULT 'en-GB',
    "time_format" VARCHAR(3) NOT NULL DEFAULT '12h',
    "date_format" VARCHAR(10) NOT NULL DEFAULT 'weekday',
    "week_start" VARCHAR(10) NOT NULL DEFAULT 'monday',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "user_preferences_language_check" CHECK ("language" IN ('en-GB')),
    CONSTRAINT "user_preferences_time_format_check" CHECK ("time_format" IN ('12h', '24h')),
    CONSTRAINT "user_preferences_date_format_check" CHECK ("date_format" IN ('weekday', 'numeric', 'iso')),
    CONSTRAINT "user_preferences_week_start_check" CHECK ("week_start" IN ('monday', 'sunday', 'saturday'))
);

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
