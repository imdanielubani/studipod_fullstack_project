-- Cookie choices saved to the account, with a history of every choice for compliance.

-- CreateEnum
CREATE TYPE "ConsentSource" AS ENUM ('BANNER', 'SETTINGS', 'SIGN_IN');

-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "consent_updated_at" TIMESTAMPTZ(3),
ADD COLUMN     "cookie_analytics" BOOLEAN,
ADD COLUMN     "cookie_preferences" BOOLEAN;

-- CreateTable
CREATE TABLE "user_consent_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "preferences" BOOLEAN NOT NULL,
    "analytics" BOOLEAN NOT NULL,
    "source" "ConsentSource" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_consent_records_user_id_created_at_idx" ON "user_consent_records"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "user_consent_records" ADD CONSTRAINT "user_consent_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
