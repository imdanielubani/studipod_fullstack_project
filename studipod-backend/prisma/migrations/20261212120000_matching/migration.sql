-- CreateEnum
CREATE TYPE "ConnectionRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN', 'EXPIRED');

-- CreateEnum
CREATE TYPE "UserBlockSource" AS ENUM ('PARTNERS', 'DISCOVER', 'PROFILE', 'MESSAGES', 'REQUESTS');

-- CreateEnum
CREATE TYPE "UserReportReason" AS ENUM ('OFFENSIVE', 'HARASSMENT', 'NO_SHOW', 'FAKE', 'SPAM', 'OTHER');

-- CreateEnum
CREATE TYPE "UserReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "MatchingEventKind" AS ENUM ('DISCOVER_VIEWED', 'PROFILE_VIEWED', 'LIMIT_REACHED');

-- CreateTable
CREATE TABLE "matching_settings" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "rules" JSONB NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "matching_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "connection_requests" (
    "id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "exam_id" VARCHAR(80) NOT NULL,
    "match_percent" SMALLINT NOT NULL,
    "note" VARCHAR(1000),
    "status" "ConnectionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "responded_at" TIMESTAMPTZ(3),

    CONSTRAINT "connection_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partnerships" (
    "id" UUID NOT NULL,
    "user_a_id" UUID NOT NULL,
    "user_b_id" UUID NOT NULL,
    "request_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),
    "ended_by_id" UUID,

    CONSTRAINT "partnerships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "source" "UserBlockSource" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blocker_id","blocked_id")
);

-- CreateTable
CREATE TABLE "user_reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reported_id" UUID NOT NULL,
    "reason" "UserReportReason" NOT NULL,
    "details" VARCHAR(500),
    "source" VARCHAR(40) NOT NULL,
    "status" "UserReportStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matching_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "MatchingEventKind" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matching_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "matching_settings_updated_by_id_idx" ON "matching_settings"("updated_by_id");

-- CreateIndex
CREATE INDEX "connection_requests_sender_id_created_at_idx" ON "connection_requests"("sender_id", "created_at");

-- CreateIndex
CREATE INDEX "connection_requests_recipient_id_status_idx" ON "connection_requests"("recipient_id", "status");

-- CreateIndex
CREATE INDEX "connection_requests_status_created_at_idx" ON "connection_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "connection_requests_created_at_idx" ON "connection_requests"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "partnerships_request_id_key" ON "partnerships"("request_id");

-- CreateIndex
CREATE INDEX "partnerships_user_a_id_ended_at_idx" ON "partnerships"("user_a_id", "ended_at");

-- CreateIndex
CREATE INDEX "partnerships_user_b_id_ended_at_idx" ON "partnerships"("user_b_id", "ended_at");

-- CreateIndex
CREATE INDEX "partnerships_created_at_idx" ON "partnerships"("created_at");

-- CreateIndex
CREATE INDEX "partnerships_ended_at_idx" ON "partnerships"("ended_at");

-- CreateIndex
CREATE INDEX "user_blocks_blocked_id_idx" ON "user_blocks"("blocked_id");

-- CreateIndex
CREATE INDEX "user_blocks_created_at_idx" ON "user_blocks"("created_at");

-- CreateIndex
CREATE INDEX "user_reports_reported_id_status_idx" ON "user_reports"("reported_id", "status");

-- CreateIndex
CREATE INDEX "user_reports_reporter_id_idx" ON "user_reports"("reporter_id");

-- CreateIndex
CREATE INDEX "user_reports_created_at_idx" ON "user_reports"("created_at");

-- CreateIndex
CREATE INDEX "matching_events_kind_created_at_idx" ON "matching_events"("kind", "created_at");

-- CreateIndex
CREATE INDEX "matching_events_user_id_kind_created_at_idx" ON "matching_events"("user_id", "kind", "created_at");

-- AddForeignKey
ALTER TABLE "matching_settings" ADD CONSTRAINT "matching_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection_requests" ADD CONSTRAINT "connection_requests_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection_requests" ADD CONSTRAINT "connection_requests_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partnerships" ADD CONSTRAINT "partnerships_user_a_id_fkey" FOREIGN KEY ("user_a_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partnerships" ADD CONSTRAINT "partnerships_user_b_id_fkey" FOREIGN KEY ("user_b_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partnerships" ADD CONSTRAINT "partnerships_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "connection_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_reported_id_fkey" FOREIGN KEY ("reported_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matching_events" ADD CONSTRAINT "matching_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One pending request per pair of candidates, whichever way it was sent.
CREATE UNIQUE INDEX "connection_requests_pending_pair_key" ON "connection_requests" (LEAST("sender_id", "recipient_id"), GREATEST("sender_id", "recipient_id")) WHERE "status" = 'PENDING';

-- One active partnership per pair; the pair is stored in order.
CREATE UNIQUE INDEX "partnerships_active_pair_key" ON "partnerships" ("user_a_id", "user_b_id") WHERE "ended_at" IS NULL;
ALTER TABLE "partnerships" ADD CONSTRAINT "partnerships_ordered_pair_check" CHECK ("user_a_id" < "user_b_id");

ALTER TABLE "connection_requests" ADD CONSTRAINT "connection_requests_not_self_check" CHECK ("sender_id" <> "recipient_id");
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_not_self_check" CHECK ("blocker_id" <> "blocked_id");
ALTER TABLE "matching_settings" ADD CONSTRAINT "matching_settings_single_row_check" CHECK ("id" = 1);
