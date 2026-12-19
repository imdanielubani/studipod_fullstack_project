-- Support ticket conversations: replies from support and the candidate, internal notes,
-- screenshots on replies, the ticket history, and the times the admin list and the
-- candidate's unread dot need.

-- CreateEnum
CREATE TYPE "SupportTicketMessageKind" AS ENUM ('CANDIDATE', 'AGENT', 'NOTE');

-- CreateEnum
CREATE TYPE "SupportTicketEventKind" AS ENUM ('ASSIGNED', 'UNASSIGNED', 'STATUS', 'PRIORITY', 'TOPIC', 'REPLIED', 'NOTE', 'CANDIDATE_REPLIED', 'REOPENED', 'CLOSED_BY_CANDIDATE');

-- AlterTable
ALTER TABLE "support_tickets" ADD COLUMN     "candidate_read_at" TIMESTAMPTZ(3),
ADD COLUMN     "closed_at" TIMESTAMPTZ(3),
ADD COLUMN     "last_activity_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "last_agent_reply_at" TIMESTAMPTZ(3),
ADD COLUMN     "waiting_since" TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP;

-- Existing tickets: nothing was answered in the app yet.
UPDATE "support_tickets" SET
    "last_activity_at" = "updated_at",
    "waiting_since" = CASE WHEN "status" = 'OPEN' THEN "created_at" ELSE NULL END,
    "closed_at" = CASE WHEN "status" = 'CLOSED' THEN "updated_at" ELSE NULL END;

-- CreateTable
CREATE TABLE "support_ticket_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "kind" "SupportTicketMessageKind" NOT NULL,
    "administrator_id" UUID,
    "body" VARCHAR(5000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_message_screenshots" (
    "message_id" UUID NOT NULL,
    "content_type" VARCHAR(20) NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_message_screenshots_pkey" PRIMARY KEY ("message_id")
);

-- CreateTable
CREATE TABLE "support_ticket_events" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "kind" "SupportTicketEventKind" NOT NULL,
    "administrator_id" UUID,
    "from_value" VARCHAR(120),
    "to_value" VARCHAR(120),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "support_tickets_assigned_to_id_status_idx" ON "support_tickets"("assigned_to_id", "status");

-- CreateIndex
CREATE INDEX "support_tickets_last_activity_at_idx" ON "support_tickets"("last_activity_at");

-- CreateIndex
CREATE INDEX "support_ticket_messages_ticket_id_created_at_idx" ON "support_ticket_messages"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "support_ticket_messages_administrator_id_idx" ON "support_ticket_messages"("administrator_id");

-- CreateIndex
CREATE INDEX "support_ticket_events_ticket_id_created_at_idx" ON "support_ticket_events"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "support_ticket_events_administrator_id_idx" ON "support_ticket_events"("administrator_id");

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_message_screenshots" ADD CONSTRAINT "support_ticket_message_screenshots_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "support_ticket_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_events" ADD CONSTRAINT "support_ticket_events_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_events" ADD CONSTRAINT "support_ticket_events_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;
