import type { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import type { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { BookingsStoreService } from '../../modules/bookings/bookings-store.service';
import { FEEDBACK_ERROR_CODES } from '../../modules/feedback/feedback.constants';
import type { ModerationCasesService } from '../../modules/moderation/moderation-cases.service';
import type { NotificationEvents } from '../../modules/notifications/notification-events.service';
import type { FeedbackDto } from './dto/feedback.dto';
import { SessionFeedbackService } from './session-feedback.service';

const END = new Date('2026-12-16T20:00:00.000Z');
const HOUR = 3_600_000;
const SOON = new Date(END.getTime() + HOUR);

const person = (id: string, firstName: string, lastName: string) => ({
  id,
  firstName,
  lastName,
  email: `${id}@example.com`,
  photoKey: null,
});

const seat = (userId: string, name: [string, string], over: Record<string, unknown> = {}) => ({
  userId,
  role: userId === 'me' ? 'ORGANISER' : 'INVITEE',
  response: 'ACCEPTED',
  leftAt: null,
  noShowAt: null,
  noShowReversedAt: null,
  user: person(userId, ...name),
  ...over,
});

function makeSession(over: Record<string, unknown> = {}) {
  return {
    id: 'session-1',
    status: 'COMPLETED',
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    startsAt: new Date(END.getTime() - HOUR),
    endsAt: END,
    minutes: 60,
    participants: [seat('me', ['Daniel', 'Ubani']), seat('sarah', ['Sarah', 'Okafor'])],
    ...over,
  };
}

type Row = {
  id: string;
  sessionId: string;
  userId: string;
  rating: number;
  tags: string[];
  comment: string | null;
  studyAgain: boolean | null;
  reportedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function setup(options: { session?: unknown; row?: Row | null; createFails?: Error } = {}) {
  let row: Row | null = options.row ?? null;
  const prisma = {
    sessionFeedback: {
      findUnique: jest.fn(() => Promise.resolve(row)),
      create: jest.fn(({ data }: { data: Omit<Row, 'id' | 'updatedAt'> }) => {
        if (options.createFails) return Promise.reject(options.createFails);
        row = { id: 'fb-1', updatedAt: data.createdAt, ...data };
        return Promise.resolve(row);
      }),
      updateMany: jest.fn(({ data }: { data: Partial<Row> }) => {
        if (!row) return Promise.resolve({ count: 0 });
        row = { ...row, ...data };
        return Promise.resolve({ count: 1 });
      }),
    },
    notification: { updateMany: jest.fn(() => Promise.resolve({ count: 1 })) },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((work: (tx: unknown) => Promise<unknown>) => work(prisma));
  const store = {
    sweep: jest.fn(() => Promise.resolve()),
    find: jest.fn(() =>
      Promise.resolve(options.session === undefined ? makeSession() : options.session),
    ),
  };
  const cases = { fileCandidateReport: jest.fn(() => Promise.resolve('case-1')) };
  const events = { moderationChanged: jest.fn(() => Promise.resolve()) };
  const storage = { publicUrlOrNull: jest.fn(() => null) };
  const service = new SessionFeedbackService(
    prisma as unknown as PrismaService,
    store as unknown as BookingsStoreService,
    cases as unknown as ModerationCasesService,
    events as unknown as NotificationEvents,
    storage as unknown as ObjectStorage,
    { moderationReported: jest.fn() } as unknown as AdminAlerts,
  );
  return { service, prisma, cases, events };
}

const BODY: FeedbackDto = {
  rating: 4,
  tags: ['focused', 'wellPrepared'],
  comment: '  Great run through the doses.  ',
  studyAgain: true,
};

const given = (over: Partial<Row> = {}): Row => ({
  id: 'fb-1',
  sessionId: 'session-1',
  userId: 'me',
  rating: 3,
  tags: [],
  comment: null,
  studyAgain: null,
  reportedAt: null,
  createdAt: SOON,
  updatedAt: SOON,
  ...over,
});

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error: unknown) {
    return (error as { code?: string }).code;
  }
}

describe('SessionFeedbackService.state', () => {
  it('is open after the session, with the people who took part and the options', async () => {
    const { service } = setup();
    const state = await service.state('me', 'session-1', SOON);
    expect(state).toMatchObject({
      status: 'open',
      canGive: true,
      canEdit: false,
      closesAt: '2026-12-23T20:00:00.000Z',
      editableUntil: null,
      feedback: null,
      partners: [{ id: 'sarah', fullName: 'Sarah Okafor', firstName: 'Sarah', initials: 'SO' }],
    });
    expect(state.options.tags).toHaveLength(10);
  });

  it('is 404 for someone without a seat', async () => {
    const { service } = setup();
    expect(await codeOf(service.state('stranger', 'session-1', SOON))).toBe('sessions.not_found');
  });

  it('is unavailable before the session ends', async () => {
    const { service } = setup({ session: makeSession({ status: 'CONFIRMED' }) });
    const early = new Date(END.getTime() - 10 * 60_000);
    const state = await service.state('me', 'session-1', early);
    expect(state).toMatchObject({ status: 'unavailable', canGive: false, closesAt: null });
  });
});

describe('SessionFeedbackService.give', () => {
  it('saves the cleaned feedback once and marks the "Rate your session" notice read', async () => {
    const { service, prisma, cases } = setup();
    const state = await service.give('me', 'session-1', BODY, SOON);
    expect(prisma.sessionFeedback.create).toHaveBeenCalledWith({
      data: {
        sessionId: 'session-1',
        userId: 'me',
        rating: 4,
        tags: ['wellPrepared', 'focused'],
        comment: 'Great run through the doses.',
        studyAgain: true,
        reportedAt: null,
        createdAt: SOON,
      },
    });
    expect(cases.fileCandidateReport).not.toHaveBeenCalled();
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { readAt: SOON } }),
    );
    expect(JSON.stringify(prisma.notification.updateMany.mock.calls)).toContain('session.feedback');
    expect(state).toMatchObject({
      status: 'given',
      canEdit: true,
      feedback: { rating: 4, reported: false },
    });
  });

  it('refuses a second feedback', async () => {
    const { service } = setup({ row: given() });
    expect(await codeOf(service.give('me', 'session-1', BODY, SOON))).toBe(
      FEEDBACK_ERROR_CODES.alreadyGiven,
    );
  });

  it('turns a race on the unique key into already given', async () => {
    const race = new Prisma.PrismaClientKnownRequestError('Unique', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const { service } = setup({ createFails: race });
    expect(await codeOf(service.give('me', 'session-1', BODY, SOON))).toBe(
      FEEDBACK_ERROR_CODES.alreadyGiven,
    );
  });

  it('refuses after 7 days', async () => {
    const { service } = setup();
    const late = new Date(END.getTime() + 8 * 24 * HOUR);
    expect(await codeOf(service.give('me', 'session-1', BODY, late))).toBe(
      FEEDBACK_ERROR_CODES.closed,
    );
  });

  it('refuses a cancelled session and someone marked as a no-show', async () => {
    const cancelled = setup({ session: makeSession({ status: 'CANCELLED' }) });
    expect(await codeOf(cancelled.service.give('me', 'session-1', BODY, SOON))).toBe(
      FEEDBACK_ERROR_CODES.unavailable,
    );
    const noShow = setup({
      session: makeSession({
        participants: [
          seat('me', ['Daniel', 'Ubani'], { noShowAt: END }),
          seat('sarah', ['Sarah', 'Okafor']),
        ],
      }),
    });
    expect(await codeOf(noShow.service.give('me', 'session-1', BODY, SOON))).toBe(
      FEEDBACK_ERROR_CODES.unavailable,
    );
  });

  it('files "Report a problem" through Moderation in the same transaction', async () => {
    const { service, prisma, cases, events } = setup();
    const report = { userId: 'sarah', reason: 'harassment' as const, details: 'Rude remarks.' };
    const state = await service.give('me', 'session-1', { ...BODY, report }, SOON);
    expect(cases.fileCandidateReport).toHaveBeenCalledWith(
      prisma,
      {
        reporterId: 'me',
        reportedId: 'sarah',
        reason: 'harassment',
        details: 'Rude remarks.',
        source: 'sessions',
        messageIds: [],
      },
      SOON,
    );
    expect(events.moderationChanged).toHaveBeenCalled();
    expect(state.feedback?.reported).toBe(true);
  });

  it('maps no-show reports and refuses reporting someone outside the session', async () => {
    const { service, cases } = setup();
    await service.give(
      'me',
      'session-1',
      { ...BODY, report: { userId: 'sarah', reason: 'no-show' } },
      SOON,
    );
    expect(cases.fileCandidateReport).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ reason: 'noShow', details: null }),
      SOON,
    );
    const other = setup();
    expect(
      await codeOf(
        other.service.give(
          'me',
          'session-1',
          { ...BODY, report: { userId: 'stranger', reason: 'spam' } },
          SOON,
        ),
      ),
    ).toBe('VALIDATION_FAILED');
  });
});

describe('SessionFeedbackService.edit', () => {
  it('replaces the fields within 24 hours', async () => {
    const { service, prisma } = setup({ row: given() });
    const state = await service.edit('me', 'session-1', { rating: 5, tags: [] }, SOON);
    expect(prisma.sessionFeedback.updateMany).toHaveBeenCalledWith({
      where: { id: 'fb-1' },
      data: { rating: 5, tags: [], comment: null, studyAgain: null },
    });
    expect(state.feedback?.rating).toBe(5);
  });

  it('is 404 before any feedback and 409 after 24 hours', async () => {
    const none = setup();
    expect(await codeOf(none.service.edit('me', 'session-1', BODY, SOON))).toBe(
      FEEDBACK_ERROR_CODES.notFound,
    );
    const old = setup({ row: given() });
    const later = new Date(SOON.getTime() + 25 * HOUR);
    expect(await codeOf(old.service.edit('me', 'session-1', BODY, later))).toBe(
      FEEDBACK_ERROR_CODES.editClosed,
    );
  });

  it('allows one report per feedback', async () => {
    const { service } = setup({ row: given({ reportedAt: SOON }) });
    const report = { userId: 'sarah', reason: 'other' as const };
    expect(await codeOf(service.edit('me', 'session-1', { ...BODY, report }, SOON))).toBe(
      FEEDBACK_ERROR_CODES.alreadyReported,
    );
  });
});
