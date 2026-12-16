import { REMINDER_RULE_DEFAULTS } from '../../modules/notifications/reminder-rules';
import { NotificationsProcessor } from './notifications.processor';

// "Rate your session" in the worker. Built from the prototype so the test doesn't depend on
// the processor's other collaborators.

const END = new Date('2026-12-16T20:00:00.000Z');
const NOW = new Date(END.getTime() + 15 * 60_000);
const JOB = { sessionId: 'session-1', userId: 'me', endsAt: END.toISOString() };

const seat = (userId: string, over: Record<string, unknown> = {}) => ({
  userId,
  response: 'ACCEPTED',
  leftAt: null,
  noShowAt: null,
  noShowReversedAt: null,
  ...over,
});

function setup(
  options: {
    rateSession?: boolean;
    session?: unknown;
    given?: number;
    asked?: number;
    blocks?: { blockerId: string; blockedId: string }[];
  } = {},
) {
  const prisma = {
    studySession: {
      findUnique: jest.fn(() =>
        Promise.resolve(
          options.session === undefined
            ? { status: 'COMPLETED', endsAt: END, participants: [seat('sarah'), seat('me')] }
            : options.session,
        ),
      ),
    },
    sessionFeedback: { count: jest.fn(() => Promise.resolve(options.given ?? 0)) },
    notification: { count: jest.fn(() => Promise.resolve(options.asked ?? 0)) },
    userBlock: { findMany: jest.fn(() => Promise.resolve(options.blocks ?? [])) },
  };
  const settings = {
    rules: jest.fn(() =>
      Promise.resolve({
        ...REMINDER_RULE_DEFAULTS,
        session: { ...REMINDER_RULE_DEFAULTS.session, rateSession: options.rateSession ?? true },
      }),
    ),
  };
  const notifications = { create: jest.fn(() => Promise.resolve({ id: 'n1' })) };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const processor = Object.assign(Object.create(NotificationsProcessor.prototype) as object, {
    prisma,
    settings,
    notifications,
    producer,
  }) as unknown as NotificationsProcessor;
  return { processor, prisma, notifications, producer };
}

describe('NotificationsProcessor.sessionFeedback', () => {
  it('asks in-app and by push, naming the partner', async () => {
    const { processor, notifications, producer } = setup();
    await expect(processor.sessionFeedback(JOB, NOW)).resolves.toEqual({ status: 'queued' });
    const ref = { sessionId: 'session-1', actorId: 'sarah' };
    expect(notifications.create).toHaveBeenCalledWith('me', 'session.feedback', ref);
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'session.feedback',
      userId: 'me',
      ref,
    });
  });

  it('is skipped when the rule is off', async () => {
    const { processor, notifications, prisma } = setup({ rateSession: false });
    await expect(processor.sessionFeedback(JOB, NOW)).resolves.toEqual({ status: 'skipped' });
    expect(prisma.studySession.findUnique).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('is skipped once feedback was given or the notice already went', async () => {
    for (const options of [{ given: 1 }, { asked: 1 }]) {
      const { processor, notifications } = setup(options);
      await expect(processor.sessionFeedback(JOB, NOW)).resolves.toEqual({ status: 'skipped' });
      expect(notifications.create).not.toHaveBeenCalled();
    }
  });

  it('is skipped when the session moved, was cancelled or they did not take part', async () => {
    const sessions = [
      { status: 'COMPLETED', endsAt: new Date(END.getTime() + 3_600_000), participants: [] },
      { status: 'CANCELLED', endsAt: END, participants: [seat('sarah'), seat('me')] },
      {
        status: 'COMPLETED',
        endsAt: END,
        participants: [seat('sarah'), seat('me', { noShowAt: END })],
      },
      null,
    ];
    for (const session of sessions) {
      const { processor, notifications } = setup({ session });
      await expect(processor.sessionFeedback(JOB, NOW)).resolves.toEqual({ status: 'skipped' });
      expect(notifications.create).not.toHaveBeenCalled();
    }
  });

  it('names someone who is not blocked, or skips when everyone is', async () => {
    const group = {
      status: 'COMPLETED',
      endsAt: END,
      participants: [seat('sarah'), seat('tom'), seat('me')],
    };
    const some = setup({ session: group, blocks: [{ blockerId: 'me', blockedId: 'sarah' }] });
    await some.processor.sessionFeedback(JOB, NOW);
    expect(some.notifications.create).toHaveBeenCalledWith('me', 'session.feedback', {
      sessionId: 'session-1',
      actorId: 'tom',
    });
    const all = setup({
      blocks: [{ blockerId: 'sarah', blockedId: 'me' }],
    });
    await expect(all.processor.sessionFeedback(JOB, NOW)).resolves.toEqual({ status: 'skipped' });
  });
});
