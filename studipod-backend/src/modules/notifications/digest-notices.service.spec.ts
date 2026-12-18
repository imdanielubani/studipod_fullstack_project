import type { PrismaService } from '../../database/prisma.service';
import { bestExam, DigestNoticesService } from './digest-notices.service';
import { REMINDER_RULE_DEFAULTS } from './reminder-rules';
import type { ScheduledNoticeSender } from './scheduled-notice-sender';

const DAY = 86_400_000;
const RULES = REMINDER_RULE_DEFAULTS;
const london = (extra: object = {}) => ({ location: { timezone: 'Europe/London' }, ...extra });

describe('bestExam (new people on your exam)', () => {
  const since = new Date('2026-12-10T00:00:00Z');
  const fresh = new Date('2026-12-12T00:00:00Z');
  const old = new Date('2026-12-05T00:00:00Z');
  const row = {
    user_id: 'me',
    answers: { exam: { exams: [{ examId: 'frca' }, { examId: 'mrcp' }] } },
  };

  it('counts new people per exam and names the exam with the most', () => {
    const newcomers = new Map([
      ['frca', [{ userId: 'a', finishedAt: fresh }]],
      [
        'mrcp',
        [
          { userId: 'b', finishedAt: fresh },
          { userId: 'c', finishedAt: fresh },
        ],
      ],
    ]);
    expect(bestExam(row, newcomers, since, new Set())).toEqual({ examId: 'mrcp', count: 2 });
  });

  it('leaves out the person themselves, people blocked either way and people seen before', () => {
    const newcomers = new Map([
      [
        'frca',
        [
          { userId: 'me', finishedAt: fresh },
          { userId: 'blocked', finishedAt: fresh },
          { userId: 'earlier', finishedAt: old },
        ],
      ],
    ]);
    expect(bestExam(row, newcomers, since, new Set(['me|blocked']))).toBeNull();
  });
});

function setup(options: { raw?: unknown[][]; counts?: number[]; claimed?: number } = {}) {
  const raw = [...(options.raw ?? [])];
  const prisma = {
    $queryRaw: jest.fn(() => Promise.resolve(raw.shift() ?? [])),
    scheduledNotice: { findMany: jest.fn(() => Promise.resolve([])) },
    userBlock: { findMany: jest.fn(() => Promise.resolve([])) },
    studySessionParticipant: { count: jest.fn(() => Promise.resolve(options.counts?.[0] ?? 0)) },
    partnership: { count: jest.fn(() => Promise.resolve(options.counts?.[1] ?? 0)) },
    catalogueExam: {
      findMany: jest.fn(() =>
        Promise.resolve([
          { id: 'gb-new-1', countryCode: 'GB' },
          { id: 'gb-new-2', countryCode: 'GB' },
        ]),
      ),
      updateMany: jest.fn(() => Promise.resolve({ count: options.claimed ?? 1 })),
    },
    catalogueRequestAsker: { findMany: jest.fn(() => Promise.resolve([])) },
  };
  const sender = { send: jest.fn(() => Promise.resolve(true)) };
  const service = new DigestNoticesService(
    prisma as unknown as PrismaService,
    sender as unknown as ScheduledNoticeSender,
  );
  return { service, prisma, sender };
}

describe('DigestNoticesService.newPeople', () => {
  const now = new Date('2026-12-16T10:00:00Z');

  it('tells someone how many new people are preparing for their exam', async () => {
    const newcomers = [
      { exam_id: 'frca', user_id: 'n1', finished_at: new Date(now.getTime() - DAY) },
      { exam_id: 'frca', user_id: 'n2', finished_at: new Date(now.getTime() - 2 * DAY) },
    ];
    const recipients = [
      { user_id: 'me', answers: london({ exam: { exams: [{ examId: 'frca' }] } }) },
    ];
    const { service, sender } = setup({ raw: [newcomers, recipients] });
    expect(await service.newPeople(RULES, now)).toBe(1);
    expect(sender.send).toHaveBeenCalledWith(
      {
        userId: 'me',
        key: 'partner.new-on-exam',
        occasion: '2026-12-16',
        ref: { examId: 'frca', count: '2' },
        // Kept as when it was sent: the next one waits a week from this run.
        at: now,
      },
      RULES,
    );
  });

  it('sends nothing when nobody new joined any exam', async () => {
    const { service, prisma } = setup({ raw: [[]] });
    expect(await service.newPeople(RULES, now)).toBe(0);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('waits a week after the last notice', async () => {
    const newcomers = [
      { exam_id: 'frca', user_id: 'n1', finished_at: new Date(now.getTime() - DAY) },
    ];
    const recipients = [
      { user_id: 'me', answers: london({ exam: { exams: [{ examId: 'frca' }] } }) },
    ];
    const { service, prisma, sender } = setup({ raw: [newcomers, recipients] });
    prisma.scheduledNotice.findMany.mockResolvedValueOnce([
      { userId: 'me', createdAt: new Date(now.getTime() - 3 * DAY) },
    ] as never);
    expect(await service.newPeople(RULES, now)).toBe(0);
    expect(sender.send).not.toHaveBeenCalled();
  });
});

describe('DigestNoticesService.weeklySummary', () => {
  // Monday 21 December, 09:30 in London.
  const monday = new Date('2026-12-21T09:30:00Z');
  const person = [{ user_id: 'me', answers: london() }];

  it('sends the week’s numbers on Monday morning', async () => {
    const { service, sender } = setup({ raw: [person, [{ count: 3n }]], counts: [2, 1] });
    expect(await service.weeklySummary(RULES, monday)).toBe(1);
    expect(sender.send).toHaveBeenCalledWith(
      {
        userId: 'me',
        key: 'account.weekly-summary',
        occasion: '2026-12-21',
        ref: { sessions: '2', partners: '1', unread: '3' },
      },
      RULES,
    );
  });

  it('is skipped when there is nothing new', async () => {
    const { service, sender } = setup({ raw: [person, [{ count: 0n }]], counts: [0, 0] });
    expect(await service.weeklySummary(RULES, monday)).toBe(0);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('reads nobody on a Thursday', async () => {
    const { service, prisma } = setup();
    expect(await service.weeklySummary(RULES, new Date('2026-12-17T09:30:00Z'))).toBe(0);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});

describe('DigestNoticesService.newExams', () => {
  const now = new Date('2026-12-16T08:00:00Z');

  it('claims each new exam once and tells people in its country, once a day', async () => {
    const people = [
      { user_id: 'a', answers: { exam: { exams: [] } } },
      {
        user_id: 'b',
        answers: { exam: { exams: [{ examId: 'gb-new-1' }, { examId: 'gb-new-2' }] } },
      },
    ];
    const { service, prisma, sender } = setup({ raw: [people] });
    expect(await service.newExams(RULES, now)).toBe(1);
    expect(prisma.catalogueExam.updateMany).toHaveBeenCalledWith({
      where: { id: 'gb-new-1', directoryNotifiedAt: null },
      data: { directoryNotifiedAt: now },
    });
    expect(sender.send).toHaveBeenCalledTimes(1);
    expect(sender.send).toHaveBeenCalledWith(
      {
        userId: 'a',
        key: 'exam.new-in-directory',
        occasion: '2026-12-16',
        ref: { examId: 'gb-new-1', count: '2' },
      },
      RULES,
    );
  });

  it('tells nobody about exams another run already announced', async () => {
    const { service, sender } = setup({ claimed: 0 });
    expect(await service.newExams(RULES, now)).toBe(0);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('claims nothing while the rule is off', async () => {
    const { service, prisma } = setup();
    const off = { ...RULES, digests: { ...RULES.digests, newExams: false } };
    expect(await service.newExams(off, now)).toBe(0);
    expect(prisma.catalogueExam.updateMany).not.toHaveBeenCalled();
  });
});
