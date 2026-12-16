import type { PrismaService } from '../../database/prisma.service';
import { REMINDER_RULE_DEFAULTS } from './reminder-rules';
import type { ScheduledNoticeSender } from './scheduled-notice-sender';
import { countdownMonths, SetupRemindersService } from './setup-reminders.service';

const HOUR = 3_600_000;
const RULES = REMINDER_RULE_DEFAULTS;

function setup(rows: { users?: unknown[]; raw?: unknown[]; onboarding?: unknown[] } = {}) {
  const prisma = {
    user: { findMany: jest.fn(() => Promise.resolve(rows.users ?? [])) },
    candidateOnboarding: { findMany: jest.fn(() => Promise.resolve(rows.onboarding ?? [])) },
    $queryRaw: jest.fn(() => Promise.resolve(rows.raw ?? [])),
  };
  const sender = { send: jest.fn(() => Promise.resolve(true)) };
  const service = new SetupRemindersService(
    prisma as unknown as PrismaService,
    sender as unknown as ScheduledNoticeSender,
  );
  return { service, prisma, sender };
}

const london = (extra: object = {}) => ({ location: { timezone: 'Europe/London' }, ...extra });

describe('SetupRemindersService.finishSetup', () => {
  // 10:00 in London.
  const now = new Date('2026-12-16T10:00:00Z');
  const person = (overrides: object = {}) => ({
    id: 'u1',
    createdAt: new Date(now.getTime() - 25 * HOUR),
    emailVerifiedAt: new Date('2026-12-15T09:00:00Z'),
    onboarding: { answers: london(), completedSteps: ['welcome', 'location'] },
    scheduledNotices: [],
    ...overrides,
  });

  it('reads only active people who haven’t finished, signed up in the reminder window', async () => {
    const { service, prisma } = setup();
    await service.finishSetup(RULES, now);
    const [query] = prisma.user.findMany.mock.calls[0] as unknown as [{ where: object }];
    expect(query.where).toMatchObject({
      status: 'ACTIVE',
      onboardingCompletedAt: null,
      createdAt: {
        gt: new Date(now.getTime() - 5 * 24 * HOUR),
        lte: new Date(now.getTime() - 24 * HOUR),
      },
    });
  });

  it('sends the first reminder, linking to where they left off', async () => {
    const { service, sender } = setup({ users: [person()] });
    expect(await service.finishSetup(RULES, now)).toBe(1);
    expect(sender.send).toHaveBeenCalledWith(
      {
        userId: 'u1',
        key: 'account.finish-setup',
        occasion: 'first',
        ref: { which: 'first', step: 'profession' },
      },
      RULES,
    );
  });

  it('leaves email out for an unverified address', async () => {
    const { service, sender } = setup({ users: [person({ emailVerifiedAt: null })] });
    await service.finishSetup(RULES, now);
    expect(sender.send).toHaveBeenCalledWith(
      expect.objectContaining({ without: ['email'] }),
      RULES,
    );
  });

  it('waits for the morning in the person’s time zone', async () => {
    // 10:00 UTC is 05:00 in New York: not yet.
    const early = person({
      onboarding: { answers: { location: { timezone: 'America/New_York' } }, completedSteps: [] },
    });
    const { service, sender } = setup({ users: [early] });
    expect(await service.finishSetup(RULES, now)).toBe(0);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('never sends a reminder twice', async () => {
    const { service, sender } = setup({
      users: [person({ scheduledNotices: [{ occasion: 'first' }] })],
    });
    expect(await service.finishSetup(RULES, now)).toBe(0);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('does nothing when the rule is off', async () => {
    const { service, prisma } = setup({ users: [person()] });
    const off = { ...RULES, setup: { ...RULES.setup, finishSetup: false } };
    expect(await service.finishSetup(off, now)).toBe(0);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});

describe('SetupRemindersService.examCountdown', () => {
  it('reads only the months whose 1st is 30, 7 or 1 days away', () => {
    expect(countdownMonths(new Date('2026-12-02T12:00:00Z'))).toEqual(['2027-01']);
    expect(countdownMonths(new Date('2026-12-25T12:00:00Z'))).toEqual(['2027-01']);
    expect(countdownMonths(new Date('2026-12-31T12:00:00Z'))).toEqual(['2027-01']);
    expect(countdownMonths(new Date('2026-12-15T12:00:00Z'))).toEqual([]);
  });

  it('sends 30 days before the exam month in the morning, once per exam and step', async () => {
    const now = new Date('2026-12-02T09:30:00Z');
    const raw = [
      {
        user_id: 'u1',
        answers: london({ exam: { exams: [{ examId: 'gb-final-frca', month: '2027-01' }] } }),
      },
    ];
    const { service, sender } = setup({ raw });
    expect(await service.examCountdown(RULES, now)).toBe(1);
    expect(sender.send).toHaveBeenCalledWith(
      {
        userId: 'u1',
        key: 'exam.countdown',
        occasion: 'gb-final-frca:2027-01:30',
        ref: { examId: 'gb-final-frca', month: '2027-01', days: '30' },
      },
      RULES,
    );
  });

  it('sends the day-before notice as its own key', async () => {
    const now = new Date('2026-12-31T10:00:00Z');
    const raw = [
      { user_id: 'u1', answers: london({ exam: { exams: [{ examId: 'e1', month: '2027-01' }] } }) },
    ];
    const { service, sender } = setup({ raw });
    await service.examCountdown(RULES, now);
    expect(sender.send).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'exam.tomorrow', occasion: 'e1:2027-01:1' }),
      RULES,
    );
  });

  it('reads nothing on a day with no countdown', async () => {
    const { service, prisma } = setup();
    expect(await service.examCountdown(RULES, new Date('2026-12-15T10:00:00Z'))).toBe(0);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});

describe('SetupRemindersService.availabilityNudge', () => {
  const now = new Date('2026-12-16T10:00:00Z');
  const row = (answers: object) => ({
    userId: 'u1',
    finishedAt: new Date(now.getTime() - 2 * 24 * HOUR - HOUR),
    answers,
    user: { scheduledNotices: [] },
  });

  it('nudges someone with no study days ahead', async () => {
    const { service, sender } = setup({ onboarding: [row(london())] });
    expect(await service.availabilityNudge(RULES, now)).toBe(1);
    expect(sender.send).toHaveBeenCalledWith(
      {
        userId: 'u1',
        key: 'account.availability-nudge',
        occasion: 'first',
        ref: { which: 'first' },
      },
      RULES,
    );
  });

  it('leaves alone someone who already added study days', async () => {
    const answers = london({ 'exam-days': { days: [{ date: '2026-12-20' }] } });
    const { service, sender } = setup({ onboarding: [row(answers)] });
    expect(await service.availabilityNudge(RULES, now)).toBe(0);
    expect(sender.send).not.toHaveBeenCalled();
  });
});
