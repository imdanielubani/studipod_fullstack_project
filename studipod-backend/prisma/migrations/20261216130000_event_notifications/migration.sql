-- Event notifications: the partner request expiry reminder, "your partner is waiting in the
-- room", and @mentions in study group chats.

-- AlterTable
ALTER TABLE "connection_requests" ADD COLUMN     "expiry_reminded_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "study_session_participants" ADD COLUMN     "room_joined_at" TIMESTAMPTZ(3),
ADD COLUMN     "waiting_notice_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "message_mentions" (
    "message_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_mentions_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateIndex
CREATE INDEX "message_mentions_user_id_idx" ON "message_mentions"("user_id");

-- CreateIndex
CREATE INDEX "connection_requests_status_expires_at_idx" ON "connection_requests"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "message_mentions" ADD CONSTRAINT "message_mentions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_mentions" ADD CONSTRAINT "message_mentions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
