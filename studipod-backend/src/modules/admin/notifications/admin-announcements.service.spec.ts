import { hmacDigest } from '../../../common/utils/secure-token';
import type { PrismaService } from '../../../database/prisma.service';
import type { NotificationsProducer } from '../../../queues/producers/notifications.producer';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import type { SignInLockoutService } from '../../authentication/admin/sign-in-lockout.service';
import type { EmailContentService } from '../../email/email-content.service';
import type { EmailService } from '../../email/email.service';
import type { PushSender } from '../../push-notifications/push-sender';
import type { AuditLogService } from '../audit-logs/audit-log.service';
import type { AdminAnnouncementAudiences } from './admin-announcement-audiences.service';
import { AdminAnnouncementsService } from './admin-announcements.service';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SECRET = 'refresh-secret';
const ADMIN = { id: 'admin-1', email: 'daniel@studipod.com' } as AuthenticatedAdministrator;
const CONTEXT = { ipAddress: null, userAgent: null, requestId: 'r', location: null } as never;

function pending(overrides: object = {}) {
  const now = Date.now();
  return {
    id: ID,
    title: 'New: study groups',
    body: 'Try them today.',
    push: true,
    email: false,
    audience: {},
    scheduledAt: null,
    startedAt: null,
    cancelledAt: null,
    cancelledById: null,
    status: 'awaiting-code',
    createdById: ADMIN.id,
    codeDigest: hmacDigest(SECRET, `announcement-code:${ID}:123456`),
    codeExpiresAt: new Date(now + 60_000),
    resendAvailableAt: new Date(now + 60_000),
    resendCount: 0,
    attemptsRemaining: 5,
    expiresAt: new Date(now + 600_000),
    confirmedAt: null,
    cursor: null,
    inAppCount: 0,
    sentAt: null,
    createdAt: new Date(now),
    updatedAt: new Date(now),
    createdBy: null,
    cancelledBy: null,
    ...overrides,
  };
}

interface SetupOptions {
  /** Another announcement that went out at this time. */
  lastConfirmedAt?: Date | null;
  /** Another announcement scheduled for this time. */
  otherScheduledAt?: Date;
  queued?: boolean;
  row?: object;
  /** What a cancel's conditional update changes. */
  cancelled?: number;
}

function setup(options: SetupOptions = {}) {
  const row = pending(options.row);
  const others = [
    ...(options.lastConfirmedAt
      ? [
          {
            status: 'sent',
            scheduledAt: null,
            startedAt: options.lastConfirmedAt,
            confirmedAt: options.lastConfirmedAt,
          },
        ]
      : []),
    ...(options.otherScheduledAt
      ? [
          {
            status: 'scheduled',
            scheduledAt: options.otherScheduledAt,
            startedAt: null,
            confirmedAt: new Date(),
          },
        ]
      : []),
  ];
  const tx = {
    $executeRaw: jest.fn(() => Promise.resolve(0)),
    announcement: {
      findMany: jest.fn(() => Promise.resolve(others)),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
      create: jest.fn(() => Promise.resolve(row)),
      update: jest.fn(() => Promise.resolve(row)),
    },
  };
  const prisma = {
    $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
    $queryRaw: jest.fn(() => Promise.resolve([{ attempts_remaining: 4 }])),
    announcement: {
      findMany: tx.announcement.findMany,
      findUnique: jest.fn(() => Promise.resolve(row)),
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ ...row, status: row.scheduledAt ? 'scheduled' : 'queued' }),
      ),
      update: jest.fn(() => Promise.resolve(row)),
      updateMany: jest.fn(() => Promise.resolve({ count: options.cancelled ?? 1 })),
    },
    administrator: { findUnique: jest.fn(() => Promise.resolve({ firstName: 'Daniel' })) },
  };
  const producer = {
    announcement: jest.fn(() => Promise.resolve(options.queued ?? true)),
    announcementStart: jest.fn(() => Promise.resolve(options.queued ?? true)),
    cancelAnnouncementStart: jest.fn(() => Promise.resolve()),
  };
  const audiences = {
    checked: jest.fn((input: unknown) =>
      Promise.resolve({ countries: [], exams: [], verifiedOnly: false, ...(input as object) }),
    ),
    count: jest.fn(() => Promise.resolve(12)),
    options: jest.fn(),
    namer: jest.fn(() =>
      Promise.resolve(() => ({ countries: [], exams: [], verifiedOnly: false })),
    ),
  };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const lockout = { lockedUntil: jest.fn(() => Promise.resolve(null)), lockNow: jest.fn() };
  const mailer = { sendInBackground: jest.fn() };
  const content = { compose: jest.fn(() => Promise.resolve({ to: ADMIN.email })) };
  const service = new AdminAnnouncementsService(
    prisma as unknown as PrismaService,
    producer as unknown as NotificationsProducer,
    { isAvailable: () => false } as unknown as PushSender,
    audit as unknown as AuditLogService,
    lockout as unknown as SignInLockoutService,
    mailer as unknown as EmailService,
    content as unknown as EmailContentService,
    audiences as unknown as AdminAnnouncementAudiences,
    { admin: { refreshSecret: SECRET } } as never,
  );
  return { service, prisma, tx, producer, audit, mailer, content, audiences };
}

describe('AdminAnnouncementsService', () => {
  const input = { title: ' New: study groups ', body: 'Try them today.', push: true, email: false };

  it('saves the announcement waiting for the code and emails the code', async () => {
    const { service, tx, mailer, content, audit } = setup();
    const challenge = await service.start(ADMIN, input, CONTEXT);
    expect(challenge).toMatchObject({ challengeId: ID, maskedEmail: 'd••••@studipod.com' });
    expect(tx.announcement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: 'New: study groups',
        createdById: ADMIN.id,
      }) as unknown,
    });
    expect(content.compose).toHaveBeenCalledWith(
      'staff.action-code',
      ADMIN.email,
      expect.objectContaining({ action: 'sending an announcement' }),
    );
    expect(mailer.sendInBackground).toHaveBeenCalled();
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.notifications.announcement_code_sent' }),
    );
  });

  it('refuses a new one within 10 minutes of the last', async () => {
    const { service } = setup({ lastConfirmedAt: new Date(Date.now() - 60_000) });
    await expect(service.start(ADMIN, input, CONTEXT)).rejects.toMatchObject({
      code: 'notifications.announcement_too_soon',
    });
  });

  it('queues it for the worker once the code is right, and audits it', async () => {
    const { service, tx, producer, audit } = setup();
    const view = await service.confirm(ADMIN, ID, '123456', CONTEXT);
    expect(view.status).toBe('queued');
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.announcement.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: 'awaiting-code' },
      data: {
        status: 'queued',
        confirmedAt: expect.any(Date) as unknown,
        startedAt: expect.any(Date) as unknown,
      },
    });
    expect(producer.announcement).toHaveBeenCalledWith({ announcementId: ID });
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.notifications.announcement_sent',
        metadata: expect.objectContaining({
          reach: 12,
          everyone: true,
          push: true,
          email: false,
          scheduledAt: null,
        }) as unknown,
      }),
    );
  });

  it('says how many tries are left after a wrong code', async () => {
    const { service, producer } = setup();
    await expect(service.confirm(ADMIN, ID, '654321', CONTEXT)).rejects.toMatchObject({
      code: 'CODE_INCORRECT',
    });
    expect(producer.announcement).not.toHaveBeenCalled();
  });

  it('frees the 10 minutes again when the queue is down', async () => {
    const { service, prisma } = setup({ queued: false });
    await expect(service.confirm(ADMIN, ID, '123456', CONTEXT)).rejects.toMatchObject({
      code: 'notifications.queue_unavailable',
    });
    expect(prisma.announcement.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: { status: 'failed', confirmedAt: null, startedAt: null },
    });
  });

  it('refuses sending now when another one is scheduled within 10 minutes', async () => {
    const { service } = setup({ otherScheduledAt: new Date(Date.now() + 5 * MINUTE) });
    await expect(service.start(ADMIN, input, CONTEXT)).rejects.toMatchObject({
      code: 'notifications.announcement_too_soon',
    });
  });

  it('saves the audience and the scheduled time with the code', async () => {
    const { service, tx, content, audiences } = setup();
    const scheduledAt = new Date(Date.now() + HOUR);
    const audience = { countries: ['GB'], exams: ['frca'], verifiedOnly: true };
    await service.start(
      ADMIN,
      { ...input, audience, scheduledAt: scheduledAt.toISOString() },
      CONTEXT,
    );
    expect(audiences.checked).toHaveBeenCalledWith(audience);
    expect(tx.announcement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ audience, scheduledAt }) as unknown,
    });
    expect(content.compose).toHaveBeenCalledWith(
      'staff.action-code',
      ADMIN.email,
      expect.objectContaining({ action: 'scheduling an announcement' }),
    );
  });

  it('only schedules between 10 minutes and 30 days ahead', async () => {
    const { service, tx } = setup();
    for (const ahead of [5 * MINUTE, 31 * DAY]) {
      await expect(
        service.start(
          ADMIN,
          { ...input, scheduledAt: new Date(Date.now() + ahead).toISOString() },
          CONTEXT,
        ),
      ).rejects.toMatchObject({ code: 'notifications.schedule_out_of_range' });
    }
    expect(tx.announcement.create).not.toHaveBeenCalled();
  });

  it('refuses a scheduled time within 10 minutes of another and says the next free one', async () => {
    const other = new Date(Date.now() + HOUR);
    const { service } = setup({ otherScheduledAt: other });
    const error = await service
      .start(
        ADMIN,
        { ...input, scheduledAt: new Date(other.getTime() + 4 * MINUTE).toISOString() },
        CONTEXT,
      )
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      code: 'notifications.announcement_time_taken',
      meta: { availableAt: new Date(other.getTime() + 10 * MINUTE).toISOString() },
    });
  });

  it('schedules it once the code is right: plans the start, sends nothing yet, audits', async () => {
    const scheduledAt = new Date(Date.now() + HOUR);
    const { service, tx, producer, audit } = setup({ row: { scheduledAt } });
    const view = await service.confirm(ADMIN, ID, '123456', CONTEXT);
    expect(view.status).toBe('scheduled');
    expect(view.scheduledAt).toBe(scheduledAt.toISOString());
    expect(tx.announcement.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: 'awaiting-code' },
      data: { status: 'scheduled', confirmedAt: expect.any(Date) as unknown },
    });
    expect(producer.announcement).not.toHaveBeenCalled();
    expect(producer.announcementStart).toHaveBeenCalledWith(
      { announcementId: ID },
      scheduledAt,
      expect.any(Date),
    );
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.notifications.announcement_scheduled',
        metadata: expect.objectContaining({ scheduledAt: scheduledAt.toISOString() }) as unknown,
      }),
    );
  });

  it('checks the 10-minute rule again at confirmation', async () => {
    const scheduledAt = new Date(Date.now() + HOUR);
    const { service, tx } = setup({
      row: { scheduledAt },
      otherScheduledAt: new Date(scheduledAt.getTime() - 2 * MINUTE),
    });
    await expect(service.confirm(ADMIN, ID, '123456', CONTEXT)).rejects.toMatchObject({
      code: 'notifications.announcement_time_taken',
    });
    expect(tx.announcement.updateMany).not.toHaveBeenCalled();
  });

  it('keeps a scheduled one scheduled when the start job can’t be queued (the sweep starts it)', async () => {
    const scheduledAt = new Date(Date.now() + HOUR);
    const { service, prisma } = setup({ row: { scheduledAt }, queued: false });
    const view = await service.confirm(ADMIN, ID, '123456', CONTEXT);
    expect(view.status).toBe('scheduled');
    expect(prisma.announcement.update).not.toHaveBeenCalled();
  });

  it('cancels a scheduled one, takes back its start and audits it', async () => {
    const scheduledAt = new Date(Date.now() + HOUR);
    const { service, prisma, producer, audit } = setup({
      row: { status: 'scheduled', scheduledAt },
    });
    prisma.announcement.findUniqueOrThrow.mockResolvedValueOnce({
      ...pending({ status: 'cancelled', scheduledAt, cancelledAt: new Date() }),
    });
    const view = await service.cancel(ADMIN, ID, CONTEXT);
    expect(view.status).toBe('cancelled');
    expect(prisma.announcement.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: 'scheduled' },
      data: {
        status: 'cancelled',
        cancelledAt: expect.any(Date) as unknown,
        cancelledById: ADMIN.id,
      },
    });
    expect(producer.cancelAnnouncementStart).toHaveBeenCalledWith(ID, scheduledAt);
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.notifications.announcement_cancelled' }),
    );
  });

  it('can’t cancel one that started, and doesn’t know one waiting for its code', async () => {
    const started = setup({ row: { status: 'sending' }, cancelled: 0 });
    started.prisma.announcement.findUnique.mockResolvedValue(pending({ status: 'sending' }));
    await expect(started.service.cancel(ADMIN, ID, CONTEXT)).rejects.toMatchObject({
      code: 'notifications.announcement_not_cancellable',
      meta: { status: 'sending' },
    });
    const waiting = setup();
    await expect(waiting.service.cancel(ADMIN, ID, CONTEXT)).rejects.toMatchObject({
      code: 'notifications.not_found',
    });
    await expect(waiting.service.cancel(ADMIN, 'not-an-id', CONTEXT)).rejects.toMatchObject({
      code: 'notifications.not_found',
    });
  });
});
