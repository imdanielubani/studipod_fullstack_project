-- Admin users and Roles & permissions: invitations, suspension and removal of
-- administrators, built-in roles, and emailed-code confirmation of team changes.

-- Roles: the built-in Super Admin role is read-only in the console.
ALTER TABLE "roles" ADD COLUMN "is_system" BOOLEAN NOT NULL DEFAULT false;
UPDATE "roles" SET "is_system" = true WHERE "key" = 'super-admin';

-- Administrators: who invited them, suspension and removal.
ALTER TABLE "administrators"
    ADD COLUMN "invited_by_id" UUID,
    ADD COLUMN "suspended_at" TIMESTAMPTZ(3),
    ADD COLUMN "suspended_reason" VARCHAR(1000),
    ADD COLUMN "removed_at" TIMESTAMPTZ(3);

CREATE INDEX "administrators_invited_by_id_idx" ON "administrators"("invited_by_id");

ALTER TABLE "administrators" ADD CONSTRAINT "administrators_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Emailed-code confirmations for team changes.
CREATE TYPE "AdminTeamChallengePurpose" AS ENUM ('INVITE', 'CHANGE_ROLE', 'SUSPEND', 'REACTIVATE', 'REMOVE', 'UPDATE_ROLE', 'DELETE_ROLE');

CREATE TABLE "admin_team_challenges" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "purpose" "AdminTeamChallengePurpose" NOT NULL,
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

    CONSTRAINT "admin_team_challenges_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "admin_team_challenges_administrator_id_consumed_at_idx" ON "admin_team_challenges"("administrator_id", "consumed_at");

ALTER TABLE "admin_team_challenges" ADD CONSTRAINT "admin_team_challenges_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;
