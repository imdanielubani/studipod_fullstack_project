-- CreateEnum
CREATE TYPE "StudySessionStatus" AS ENUM ('PROPOSED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'DECLINED', 'EXPIRED', 'NO_SHOW', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "StudySessionVisibility" AS ENUM ('PRIVATE', 'GROUP', 'OPEN');

-- CreateEnum
CREATE TYPE "StudySessionKind" AS ENUM ('BOOKED', 'INSTANT');

-- CreateEnum
CREATE TYPE "SessionCancelReason" AS ENUM ('CAME_UP', 'UNWELL', 'WORK', 'OTHER', 'ADMIN');

-- CreateEnum
CREATE TYPE "SessionParticipantRole" AS ENUM ('ORGANISER', 'INVITEE');

-- CreateEnum
CREATE TYPE "SessionParticipantResponse" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "StudySessionEventKind" AS ENUM ('PROPOSED', 'CONFIRMED', 'NEW_TIME_PROPOSED', 'NEW_TIME_ACCEPTED', 'NEW_TIME_DECLINED', 'DECLINED', 'WITHDRAWN', 'CANCELLED', 'NO_SHOW', 'NO_SHOW_REVERSED', 'LATE_CANCELLATION_CLEARED', 'DISPUTED', 'DISPUTE_RESOLVED');

-- CreateEnum
CREATE TYPE "BookingDisputeStatus" AS ENUM ('OPEN', 'UPHELD', 'REVERSED');

-- CreateTable
CREATE TABLE "booking_settings" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "rules" JSONB NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "booking_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_sessions" (
    "id" UUID NOT NULL,
    "organiser_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "exam_id" VARCHAR(80) NOT NULL,
    "kind" "StudySessionKind" NOT NULL DEFAULT 'BOOKED',
    "visibility" "StudySessionVisibility" NOT NULL DEFAULT 'PRIVATE',
    "status" "StudySessionStatus" NOT NULL DEFAULT 'PROPOSED',
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "minutes" SMALLINT NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "message" VARCHAR(500),
    "pending_starts_at" TIMESTAMPTZ(3),
    "pending_ends_at" TIMESTAMPTZ(3),
    "pending_proposed_by_id" UUID,
    "pending_proposed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancelled_by_admin_id" UUID,
    "cancel_reason" "SessionCancelReason",
    "cancel_message" VARCHAR(500),
    "cancel_is_late" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "study_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_session_participants" (
    "session_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "SessionParticipantRole" NOT NULL,
    "response" "SessionParticipantResponse" NOT NULL DEFAULT 'PENDING',
    "responded_at" TIMESTAMPTZ(3),
    "left_at" TIMESTAMPTZ(3),
    "late_cancellation_at" TIMESTAMPTZ(3),
    "late_cleared_at" TIMESTAMPTZ(3),
    "no_show_at" TIMESTAMPTZ(3),
    "no_show_marked_by_id" UUID,
    "no_show_reversed_at" TIMESTAMPTZ(3),

    CONSTRAINT "study_session_participants_pkey" PRIMARY KEY ("session_id","user_id")
);

-- CreateTable
CREATE TABLE "study_session_events" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "kind" "StudySessionEventKind" NOT NULL,
    "actor_user_id" UUID,
    "actor_admin_id" UUID,
    "note" VARCHAR(500),
    "data" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_session_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_disputes" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "message" VARCHAR(1000),
    "status" "BookingDisputeStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),
    "resolved_by_id" UUID,
    "resolution_note" VARCHAR(500),

    CONSTRAINT "booking_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_restrictions" (
    "user_id" UUID NOT NULL,
    "until" TIMESTAMPTZ(3) NOT NULL,
    "note" VARCHAR(500) NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_restrictions_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "booking_settings_updated_by_id_idx" ON "booking_settings"("updated_by_id");

-- CreateIndex
CREATE INDEX "study_sessions_organiser_id_created_at_idx" ON "study_sessions"("organiser_id", "created_at");

-- CreateIndex
CREATE INDEX "study_sessions_status_starts_at_idx" ON "study_sessions"("status", "starts_at");

-- CreateIndex
CREATE INDEX "study_sessions_status_expires_at_idx" ON "study_sessions"("status", "expires_at");

-- CreateIndex
CREATE INDEX "study_sessions_status_ends_at_idx" ON "study_sessions"("status", "ends_at");

-- CreateIndex
CREATE INDEX "study_sessions_starts_at_idx" ON "study_sessions"("starts_at");

-- CreateIndex
CREATE INDEX "study_sessions_cancelled_at_idx" ON "study_sessions"("cancelled_at");

-- CreateIndex
CREATE INDEX "study_sessions_pending_proposed_by_id_idx" ON "study_sessions"("pending_proposed_by_id");

-- CreateIndex
CREATE INDEX "study_sessions_cancelled_by_id_idx" ON "study_sessions"("cancelled_by_id");

-- CreateIndex
CREATE INDEX "study_sessions_cancelled_by_admin_id_idx" ON "study_sessions"("cancelled_by_admin_id");

-- CreateIndex
CREATE INDEX "study_session_participants_user_id_response_idx" ON "study_session_participants"("user_id", "response");

-- CreateIndex
CREATE INDEX "study_session_participants_no_show_at_idx" ON "study_session_participants"("no_show_at");

-- CreateIndex
CREATE INDEX "study_session_participants_late_cancellation_at_idx" ON "study_session_participants"("late_cancellation_at");

-- CreateIndex
CREATE INDEX "study_session_participants_no_show_marked_by_id_idx" ON "study_session_participants"("no_show_marked_by_id");

-- CreateIndex
CREATE INDEX "study_session_events_session_id_created_at_idx" ON "study_session_events"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "study_session_events_actor_user_id_idx" ON "study_session_events"("actor_user_id");

-- CreateIndex
CREATE INDEX "study_session_events_actor_admin_id_idx" ON "study_session_events"("actor_admin_id");

-- CreateIndex
CREATE INDEX "booking_disputes_status_created_at_idx" ON "booking_disputes"("status", "created_at");

-- CreateIndex
CREATE INDEX "booking_disputes_user_id_idx" ON "booking_disputes"("user_id");

-- CreateIndex
CREATE INDEX "booking_disputes_resolved_by_id_idx" ON "booking_disputes"("resolved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_disputes_session_id_user_id_key" ON "booking_disputes"("session_id", "user_id");

-- CreateIndex
CREATE INDEX "booking_restrictions_until_idx" ON "booking_restrictions"("until");

-- CreateIndex
CREATE INDEX "booking_restrictions_created_by_id_idx" ON "booking_restrictions"("created_by_id");

-- AddForeignKey
ALTER TABLE "booking_settings" ADD CONSTRAINT "booking_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_organiser_id_fkey" FOREIGN KEY ("organiser_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_pending_proposed_by_id_fkey" FOREIGN KEY ("pending_proposed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_cancelled_by_admin_id_fkey" FOREIGN KEY ("cancelled_by_admin_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_session_participants" ADD CONSTRAINT "study_session_participants_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_session_participants" ADD CONSTRAINT "study_session_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_session_participants" ADD CONSTRAINT "study_session_participants_no_show_marked_by_id_fkey" FOREIGN KEY ("no_show_marked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_session_events" ADD CONSTRAINT "study_session_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_session_events" ADD CONSTRAINT "study_session_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_session_events" ADD CONSTRAINT "study_session_events_actor_admin_id_fkey" FOREIGN KEY ("actor_admin_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_disputes" ADD CONSTRAINT "booking_disputes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_disputes" ADD CONSTRAINT "booking_disputes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_disputes" ADD CONSTRAINT "booking_disputes_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_restrictions" ADD CONSTRAINT "booking_restrictions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_restrictions" ADD CONSTRAINT "booking_restrictions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

