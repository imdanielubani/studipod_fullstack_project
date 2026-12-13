import type { PrismaService } from '../../database/prisma.service';
import type { EmailService } from '../../modules/email/email.service';
import type { CandidateAuthEmails } from './candidate-auth.emails';
import type { CandidateEmailVerificationService } from './candidate-email-verification.service';
import { VerificationRemindersService } from './verification-reminders.service';

const NOW = new Date('2026-12-13T12:20:00.000Z');
const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR);

interface Row {
  id: string;
  email: string;
  firstName: string;
  createdAt: Date;
  verifyReminders: number;
  verifyRemindedAt: Date | null;
}

const row = (
  id: string,
  ageHours: number,
  verifyReminders = 0,
  remindedHoursAgo?: number,
): Row => ({
  id,
  email: `${id}@example.com`,
  firstName: 'Amara',
  createdAt: hoursAgo(ageHours),
  verifyReminders,
  verifyRemindedAt: remindedHoursAgo === undefined ? null : hoursAgo(remindedHoursAgo),
});

function setup(pages: Row[][], options: { claimed?: number; code?: string | null } = {}) {
  const tx = {
    user: { updateMany: jest.fn(() => Promise.resolve({ count: options.claimed ?? 1 })) },
  };
  const findMany = jest.fn();
  for (const page of pages) findMany.mockResolvedValueOnce(page);
  findMany.mockResolvedValue([]);
  const rolledBack: unknown[] = [];
  const prisma = {
    user: { findMany },
    $transaction: jest.fn(async (work: (client: typeof tx) => Promise<unknown>) => {
      try {
        return await work(tx);
      } catch (error: unknown) {
        rolledBack.push(error);
        throw error;
      }
    }),
  };
  const verification = {
    issueCode: jest.fn(() => Promise.resolve(options.code === undefined ? '482913' : options.code)),
  };
  const emails = {
    verificationReminder: jest.fn((to: Row, code: string, which: string) =>
      Promise.resolve({ to: to.email, subject: `${which}:${code}`, text: '', html: '' }),
    ),
  };
  const mailer = { send: jest.fn(() => Promise.resolve()) };
  const service = new VerificationRemindersService(
    prisma as unknown as PrismaService,
    verification as unknown as CandidateEmailVerificationService,
    emails as unknown as CandidateAuthEmails,
    mailer as unknown as EmailService,
  );
  return { service, prisma, tx, verification, emails, mailer, findMany, rolledBack };
}

describe('VerificationRemindersService', () => {
  it('only looks at active, unverified password sign-ups between 24 hours and 4 days old', async () => {
    const { service, findMany } = setup([[]]);
    await service.run(NOW);
    const [args] = findMany.mock.calls[0] as [Record<string, unknown>];
    expect(args).toMatchObject({
      where: {
        status: 'ACTIVE',
        emailVerifiedAt: null,
        passwordHash: { not: null },
        identities: { none: {} },
        verifyReminders: { lt: 2 },
        createdAt: { gt: hoursAgo(96), lte: hoursAgo(24) },
      },
      orderBy: { id: 'asc' },
      take: 200,
    });
  });

  it('sends the first and final reminders with a new code each', async () => {
    const { service, emails, mailer, tx, verification } = setup([
      [row('a', 30), row('b', 80, 1, 50), row('c', 40, 1, 10)],
    ]);
    await expect(service.run(NOW)).resolves.toEqual({ sent: 2, skipped: 0 });
    expect(emails.verificationReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a' }),
      '482913',
      'first',
    );
    expect(emails.verificationReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b' }),
      '482913',
      'final',
    );
    expect(mailer.send).toHaveBeenCalledTimes(2);
    expect(verification.issueCode).toHaveBeenCalledWith(tx, 'a', NOW);
  });

  it('claims each reminder with a conditional update before issuing the code', async () => {
    const { service, tx } = setup([[row('a', 30), row('b', 80, 1, 50)]]);
    await service.run(NOW);
    expect(tx.user.updateMany).toHaveBeenNthCalledWith(1, {
      where: expect.objectContaining({
        id: 'a',
        status: 'ACTIVE',
        emailVerifiedAt: null,
        passwordHash: { not: null },
        identities: { none: {} },
        verifyReminders: { in: [0] },
      }) as unknown,
      data: { verifyReminders: 1, verifyRemindedAt: NOW },
    });
    expect(tx.user.updateMany).toHaveBeenNthCalledWith(2, {
      where: expect.objectContaining({
        id: 'b',
        verifyReminders: { in: [0, 1] },
        OR: [{ verifyRemindedAt: null }, { verifyRemindedAt: { lte: hoursAgo(24) } }],
      }) as unknown,
      data: { verifyReminders: 2, verifyRemindedAt: NOW },
    });
  });

  it('sends nothing when another run already claimed the reminder', async () => {
    const { service, verification, mailer } = setup([[row('a', 30)]], { claimed: 0 });
    await expect(service.run(NOW)).resolves.toEqual({ sent: 0, skipped: 1 });
    expect(verification.issueCode).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('rolls the claim back while the resend cooldown runs, to try again next hour', async () => {
    const { service, mailer, rolledBack } = setup([[row('a', 30)]], { code: null });
    await expect(service.run(NOW)).resolves.toEqual({ sent: 0, skipped: 1 });
    expect(rolledBack).toHaveLength(1);
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('keeps going when one email fails, and never logs the address or code', async () => {
    const { service, mailer } = setup([[row('a', 30), row('b', 30)]]);
    mailer.send.mockRejectedValueOnce(new Error('provider down'));
    const logged = jest.spyOn(
      (service as unknown as { logger: { error: (m: string) => void } }).logger,
      'error',
    );
    logged.mockImplementation(() => undefined);
    await expect(service.run(NOW)).resolves.toEqual({ sent: 1, skipped: 1 });
    const message = String(logged.mock.calls[0]?.[0]);
    expect(message).toContain('provider down');
    expect(message).not.toContain('@example.com');
    expect(message).not.toContain('482913');
  });

  it('pages through accounts after the last id of each full page', async () => {
    const full = Array.from({ length: 200 }, (_, index) =>
      row(`u${String(index).padStart(3, '0')}`, 10),
    );
    const { service, findMany } = setup([full, [row('z', 30)]]);
    await expect(service.run(NOW)).resolves.toEqual({ sent: 1, skipped: 0 });
    expect(findMany).toHaveBeenCalledTimes(2);
    const [second] = findMany.mock.calls[1] as [{ where: { id: unknown } }];
    expect(second.where.id).toEqual({ gt: 'u199' });
  });
});
