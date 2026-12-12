-- CreateEnum
CREATE TYPE "MessagePolicy" AS ENUM ('EVERYONE', 'PARTNERS_GROUPS', 'PARTNERS');

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "accepted_at" TIMESTAMPTZ(3),
ADD COLUMN     "declined_at" TIMESTAMPTZ(3),
ADD COLUMN     "requested_at" TIMESTAMPTZ(3),
ADD COLUMN     "requester_id" UUID;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "who_can_message" "MessagePolicy" NOT NULL DEFAULT 'EVERYONE';

-- CreateTable
CREATE TABLE "message_attachments" (
    "message_id" UUID NOT NULL,
    "storage_key" VARCHAR(255) NOT NULL,
    "kind" VARCHAR(8) NOT NULL,
    "content_type" VARCHAR(64) NOT NULL,
    "file_name" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_attachments_pkey" PRIMARY KEY ("message_id")
);

-- CreateIndex
CREATE INDEX "conversations_requester_id_requested_at_idx" ON "conversations"("requester_id", "requested_at");

-- AddForeignKey
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

