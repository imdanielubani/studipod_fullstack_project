-- Each browser's push subscription remembers the sign-in (session) it was saved with, so
-- ending that session (log out, sign out a device or every other device, password or email
-- change, an administrator signing the person out, account closure) stops push there.
-- Rows saved before this have no session (null) and are linked again on the next app start.

-- AlterTable
ALTER TABLE "push_subscriptions" ADD COLUMN     "session_id" UUID;

-- CreateIndex
CREATE INDEX "push_subscriptions_session_id_idx" ON "push_subscriptions"("session_id");

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "user_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
