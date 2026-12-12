-- CreateEnum
CREATE TYPE "ModerationCaseKind" AS ENUM ('MESSAGES', 'USER');

-- CreateEnum
CREATE TYPE "ModerationCaseStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'ESCALATED', 'DECIDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ModerationSeverity" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "ModerationDecisionKind" AS ENUM ('DISMISS', 'WARN', 'RESTRICT', 'SUSPEND', 'BLOCK');

-- CreateEnum
CREATE TYPE "ModerationEventKind" AS ENUM ('SUBMITTED', 'REPORT_ADDED', 'ASSIGNED', 'ESCALATED', 'SENT_BACK', 'ACCESS_OPENED', 'ACCESS_ENDED', 'DECIDED', 'CLOSED', 'APPEALED', 'APPEAL_ANSWERED');

-- CreateEnum
CREATE TYPE "ModerationAppealStatus" AS ENUM ('WAITING', 'KEPT', 'CHANGED');

-- CreateEnum
CREATE TYPE "ModerationChallengePurpose" AS ENUM ('DECISION', 'MESSAGE_ACCESS');

-- AlterTable
ALTER TABLE "user_reports" ADD COLUMN     "case_id" UUID,
ADD COLUMN     "opened_by_id" UUID,
ALTER COLUMN "reporter_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "user_a_id" UUID NOT NULL,
    "user_b_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_message_at" TIMESTAMPTZ(3),

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_members" (
    "conversation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "last_read_at" TIMESTAMPTZ(3),
    "marked_unread" BOOLEAN NOT NULL DEFAULT false,
    "muted_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_members_pkey" PRIMARY KEY ("conversation_id","user_id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivered_at" TIMESTAMPTZ(3),
    "seen_at" TIMESTAMPTZ(3),
    "removed_at" TIMESTAMPTZ(3),

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_hides" (
    "message_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_hides_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateTable
CREATE TABLE "user_report_messages" (
    "report_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,

    CONSTRAINT "user_report_messages_pkey" PRIMARY KEY ("report_id","message_id")
);

-- CreateTable
CREATE TABLE "moderation_cases" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "kind" "ModerationCaseKind" NOT NULL,
    "subject_id" UUID NOT NULL,
    "reason" "UserReportReason" NOT NULL,
    "severity" "ModerationSeverity" NOT NULL,
    "status" "ModerationCaseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "assignee_id" UUID,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "escalated_at" TIMESTAMPTZ(3),
    "escalated_by_id" UUID,
    "escalation_reason" VARCHAR(500),
    "sent_back_at" TIMESTAMPTZ(3),
    "sent_back_by_id" UUID,
    "sent_back_advice" VARCHAR(500),
    "closed_at" TIMESTAMPTZ(3),
    "closed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "moderation_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_case_events" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "kind" "ModerationEventKind" NOT NULL,
    "administrator_id" UUID,
    "by_candidate" BOOLEAN NOT NULL DEFAULT false,
    "note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_case_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_decisions" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "ModerationDecisionKind" NOT NULL,
    "reason_category" "UserReportReason" NOT NULL,
    "note" VARCHAR(1000) NOT NULL,
    "days" SMALLINT,
    "ends_at" TIMESTAMPTZ(3),
    "decided_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appeal_by" TIMESTAMPTZ(3) NOT NULL,
    "seen_at" TIMESTAMPTZ(3),
    "reversed_at" TIMESTAMPTZ(3),
    "reversed_by_id" UUID,
    "appeal_token_digest" VARCHAR(128),
    "appeal_token_used_at" TIMESTAMPTZ(3),

    CONSTRAINT "moderation_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_appeals" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "decision_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "message" VARCHAR(1000) NOT NULL,
    "status" "ModerationAppealStatus" NOT NULL DEFAULT 'WAITING',
    "answered_by_id" UUID,
    "answer_note" VARCHAR(1000),
    "answered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_appeals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_challenges" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "purpose" "ModerationChallengePurpose" NOT NULL,
    "payload" JSONB NOT NULL,
    "code_digest" VARCHAR(128) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_available_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_count" SMALLINT NOT NULL DEFAULT 0,
    "attempts_remaining" SMALLINT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "moderation_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_access_grants" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "message_access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversations_user_b_id_idx" ON "conversations"("user_b_id");

-- CreateIndex
CREATE INDEX "conversations_last_message_at_idx" ON "conversations"("last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_user_a_id_user_b_id_key" ON "conversations"("user_a_id", "user_b_id");

-- CreateIndex
CREATE INDEX "conversation_members_user_id_idx" ON "conversation_members"("user_id");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "messages_sender_id_created_at_idx" ON "messages"("sender_id", "created_at");

-- CreateIndex
CREATE INDEX "message_hides_user_id_idx" ON "message_hides"("user_id");

-- CreateIndex
CREATE INDEX "user_report_messages_message_id_idx" ON "user_report_messages"("message_id");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_cases_number_key" ON "moderation_cases"("number");

-- CreateIndex
CREATE INDEX "moderation_cases_status_due_at_idx" ON "moderation_cases"("status", "due_at");

-- CreateIndex
CREATE INDEX "moderation_cases_subject_id_kind_status_idx" ON "moderation_cases"("subject_id", "kind", "status");

-- CreateIndex
CREATE INDEX "moderation_cases_assignee_id_idx" ON "moderation_cases"("assignee_id");

-- CreateIndex
CREATE INDEX "moderation_cases_created_at_idx" ON "moderation_cases"("created_at");

-- CreateIndex
CREATE INDEX "moderation_case_events_case_id_created_at_idx" ON "moderation_case_events"("case_id", "created_at");

-- CreateIndex
CREATE INDEX "moderation_case_events_administrator_id_idx" ON "moderation_case_events"("administrator_id");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_decisions_case_id_key" ON "moderation_decisions"("case_id");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_decisions_appeal_token_digest_key" ON "moderation_decisions"("appeal_token_digest");

-- CreateIndex
CREATE INDEX "moderation_decisions_user_id_created_at_idx" ON "moderation_decisions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "moderation_decisions_kind_created_at_idx" ON "moderation_decisions"("kind", "created_at");

-- CreateIndex
CREATE INDEX "moderation_decisions_decided_by_id_idx" ON "moderation_decisions"("decided_by_id");

-- CreateIndex
CREATE INDEX "moderation_decisions_created_at_idx" ON "moderation_decisions"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_appeals_number_key" ON "moderation_appeals"("number");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_appeals_decision_id_key" ON "moderation_appeals"("decision_id");

-- CreateIndex
CREATE INDEX "moderation_appeals_status_created_at_idx" ON "moderation_appeals"("status", "created_at");

-- CreateIndex
CREATE INDEX "moderation_appeals_user_id_idx" ON "moderation_appeals"("user_id");

-- CreateIndex
CREATE INDEX "moderation_appeals_answered_by_id_idx" ON "moderation_appeals"("answered_by_id");

-- CreateIndex
CREATE INDEX "moderation_challenges_administrator_id_consumed_at_idx" ON "moderation_challenges"("administrator_id", "consumed_at");

-- CreateIndex
CREATE INDEX "moderation_challenges_case_id_idx" ON "moderation_challenges"("case_id");

-- CreateIndex
CREATE INDEX "message_access_grants_case_id_administrator_id_idx" ON "message_access_grants"("case_id", "administrator_id");

-- CreateIndex
CREATE INDEX "message_access_grants_administrator_id_idx" ON "message_access_grants"("administrator_id");

-- CreateIndex
CREATE INDEX "user_reports_case_id_idx" ON "user_reports"("case_id");

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_a_id_fkey" FOREIGN KEY ("user_a_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_b_id_fkey" FOREIGN KEY ("user_b_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hides" ADD CONSTRAINT "message_hides_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hides" ADD CONSTRAINT "message_hides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_report_messages" ADD CONSTRAINT "user_report_messages_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "user_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_report_messages" ADD CONSTRAINT "user_report_messages_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_cases" ADD CONSTRAINT "moderation_cases_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_cases" ADD CONSTRAINT "moderation_cases_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_cases" ADD CONSTRAINT "moderation_cases_escalated_by_id_fkey" FOREIGN KEY ("escalated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_cases" ADD CONSTRAINT "moderation_cases_sent_back_by_id_fkey" FOREIGN KEY ("sent_back_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_cases" ADD CONSTRAINT "moderation_cases_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_case_events" ADD CONSTRAINT "moderation_case_events_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_case_events" ADD CONSTRAINT "moderation_case_events_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_decisions" ADD CONSTRAINT "moderation_decisions_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_decisions" ADD CONSTRAINT "moderation_decisions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_decisions" ADD CONSTRAINT "moderation_decisions_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_decisions" ADD CONSTRAINT "moderation_decisions_reversed_by_id_fkey" FOREIGN KEY ("reversed_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_appeals" ADD CONSTRAINT "moderation_appeals_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "moderation_decisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_appeals" ADD CONSTRAINT "moderation_appeals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_appeals" ADD CONSTRAINT "moderation_appeals_answered_by_id_fkey" FOREIGN KEY ("answered_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_challenges" ADD CONSTRAINT "moderation_challenges_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_challenges" ADD CONSTRAINT "moderation_challenges_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_access_grants" ADD CONSTRAINT "message_access_grants_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_access_grants" ADD CONSTRAINT "message_access_grants_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Report numbers start at RPT-2001 and appeal numbers at APL-101.
ALTER SEQUENCE "moderation_cases_number_seq" RESTART WITH 2001;
ALTER SEQUENCE "moderation_appeals_number_seq" RESTART WITH 101;

-- Open Find partners reports become Moderation cases: one per reported candidate, with the
-- most serious reason, its severity, and the earliest due time of its reports
-- (high 4 hours, medium 24 hours, low 48 hours after each report).
WITH graded AS (
    SELECT r.id, r.reported_id, r.reason, r.created_at,
        CASE
            WHEN r.reason = 'HARASSMENT' THEN 1
            WHEN r.reason IN ('SPAM', 'NO_SHOW') THEN 3
            ELSE 2
        END AS rank
    FROM "user_reports" r
    WHERE r.status = 'OPEN' AND r.case_id IS NULL
),
per_user AS (
    SELECT reported_id,
        (array_agg(reason ORDER BY rank, created_at))[1] AS reason,
        min(rank) AS rank,
        min(created_at) AS first_at,
        min(created_at + CASE rank
            WHEN 1 THEN interval '4 hours'
            WHEN 2 THEN interval '24 hours'
            ELSE interval '48 hours'
        END) AS due_at
    FROM graded
    GROUP BY reported_id
)
INSERT INTO "moderation_cases" ("id", "kind", "subject_id", "reason", "severity", "status", "due_at", "created_at", "updated_at")
SELECT gen_random_uuid(), 'USER', reported_id, reason,
    (CASE rank WHEN 1 THEN 'HIGH' WHEN 2 THEN 'MEDIUM' ELSE 'LOW' END)::"ModerationSeverity",
    'SUBMITTED', due_at, first_at, now()
FROM per_user
ORDER BY first_at;

UPDATE "user_reports" r
SET case_id = c.id
FROM "moderation_cases" c
WHERE r.status = 'OPEN' AND r.case_id IS NULL AND c.subject_id = r.reported_id AND c.kind = 'USER';

INSERT INTO "moderation_case_events" ("id", "case_id", "kind", "by_candidate", "created_at")
SELECT gen_random_uuid(), case_id,
    (CASE WHEN rn = 1 THEN 'SUBMITTED' ELSE 'REPORT_ADDED' END)::"ModerationEventKind",
    true, created_at
FROM (
    SELECT case_id, created_at, row_number() OVER (PARTITION BY case_id ORDER BY created_at, id) AS rn
    FROM "user_reports"
    WHERE case_id IS NOT NULL
) numbered;
