import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { UserStatus, type Prisma } from '../../database/prisma/generated/client';
import { EmailService } from '../../modules/email/email.service';
import { CandidateAuthEmails, type VerificationReminder } from './candidate-auth.emails';
import { CandidateEmailVerificationService } from './candidate-email-verification.service';
import {
  dueReminder,
  reminderStep,
  VERIFICATION_REMINDER_RULES as RULES,
} from './verification-reminders';

/** Accounts read per page, so one run never loads every unverified account. */
const BATCH_SIZE = 200;

/** Rolls back a claim when no new code can be issued yet (the resend cooldown is running). */
class CooldownRunning extends Error {}

export interface ReminderRun {
  readonly sent: number;
  readonly skipped: number;
}

/**
 * Reminds people who signed up with email and password and haven't verified it: once about
 * 24 hours after sign-up and a final time about 3 days after (see verification-reminders.ts).
 * Each reminder carries a new code issued like "resend". Only active accounts with a password
 * and no Google or Apple login are reminded; verified, suspended, blocked, closed and erased
 * accounts never are.
 *
 * Runs hourly in the worker. Each reminder is claimed with a conditional update of
 * `users.verify_reminders` in the same transaction as the new code, so several workers or a
 * repeated run never send the same reminder twice. A reminder whose email fails after the
 * claim is not sent again (at most once).
 */
@Injectable()
export class VerificationRemindersService {
  private readonly logger = new Logger(VerificationRemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: CandidateEmailVerificationService,
    private readonly emails: CandidateAuthEmails,
    private readonly mailer: EmailService,
  ) {}

  async run(now: Date = new Date()): Promise<ReminderRun> {
    let sent = 0;
    let skipped = 0;
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.user.findMany({
        where: { ...eligible(), ...createdBetween(now), ...(after ? { id: { gt: after } } : {}) },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
        select: {
          id: true,
          email: true,
          firstName: true,
          createdAt: true,
          verifyReminders: true,
          verifyRemindedAt: true,
        },
      });
      for (const account of page) {
        const which = dueReminder(account, now);
        if (!which) continue;
        if (await this.remind(account, which, now)) sent += 1;
        else skipped += 1;
      }
      if (page.length < BATCH_SIZE) break;
      after = page.at(-1)?.id;
    }
    if (sent > 0) this.logger.log(`Sent ${sent} verification reminder(s).`);
    return { sent, skipped };
  }

  /** Claims the reminder and issues its code together, then sends it. False when not sent. */
  private async remind(
    account: { id: string; email: string; firstName: string },
    which: VerificationReminder,
    now: Date,
  ): Promise<boolean> {
    let code: string | null;
    try {
      code = await this.claim(account.id, which, now);
    } catch (error: unknown) {
      if (!(error instanceof CooldownRunning)) {
        this.logger.error(`A verification reminder could not be prepared: ${describe(error)}`);
      }
      return false;
    }
    if (!code) return false;
    try {
      await this.mailer.send(await this.emails.verificationReminder(account, code, which));
      return true;
    } catch (error: unknown) {
      this.logger.error(`A verification reminder could not be sent: ${describe(error)}`);
      return false;
    }
  }

  /** The new code when this run won the reminder, null when another run already sent it. */
  private claim(userId: string, which: VerificationReminder, now: Date): Promise<string | null> {
    const step = reminderStep(which);
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: {
          id: userId,
          ...eligible(),
          ...createdBetween(now),
          verifyReminders: { in: step.from },
          ...(which === 'final' ? sinceLastReminder(now) : {}),
        },
        data: { verifyReminders: step.to, verifyRemindedAt: now },
      });
      if (count === 0) return null;
      const code = await this.verification.issueCode(tx, userId, now);
      if (!code) throw new CooldownRunning();
      return code;
    });
  }
}

/** Active, unverified, signed up with a password, and never used Google or Apple. */
function eligible(): Prisma.UserWhereInput {
  return {
    status: UserStatus.ACTIVE,
    emailVerifiedAt: null,
    passwordHash: { not: null },
    identities: { none: {} },
    verifyReminders: { lt: RULES.count },
  };
}

function createdBetween(now: Date): Prisma.UserWhereInput {
  return {
    createdAt: {
      gt: new Date(now.getTime() - RULES.stopAfterMs),
      lte: new Date(now.getTime() - RULES.firstAfterMs),
    },
  };
}

function sinceLastReminder(now: Date): Prisma.UserWhereInput {
  return {
    OR: [
      { verifyRemindedAt: null },
      { verifyRemindedAt: { lte: new Date(now.getTime() - RULES.minGapMs) } },
    ],
  };
}

/** The error's first line only: never an address or a code. */
function describe(error: unknown): string {
  return error instanceof Error ? (error.message.split('\n')[0] ?? error.name) : String(error);
}
