import { hmacDigest } from '../../../common/utils/secure-token';
import type { PrismaService } from '../../../database/prisma.service';
import type { NotificationsProducer } from '../../../queues/producers/notifications.producer';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import type { SignInLockoutService } from '../../authentication/admin/sign-in-lockout.service';
import type { EmailContentService } from '../../email/email-content.service';
import type { EmailService } from '../../email/email.service';
import type { PushSender } from '../../push-notifications/push-sender';
import type { AuditLogService } from '../audit-logs/audit-log.service';
import { AdminAnnouncementsService } from './admin-announcements.service';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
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
    ...overrides,
  };
}

function setup(options: { lastConfirmedAt?: Date | null; queued?: boolean } = {}) {
  const row = pending();
  const tx = {
    $executeRaw: jest.fn(() => Promise.resolve(0)),
    announcement: {
      findFirst: jest.fn(() =>
        Promise.resolve(options.lastConfirmedAt ? { confirmedAt: options.lastConfirmedAt } : null),
      ),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
      create: jest.fn(() => Promise.resolve(row)),
      update: jest.fn(() => Promise.resolve(row)),
    },
  };
  const prisma = {
    $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
    $queryRaw: jest.fn(() => Promise.resolve([{ attempts_remaining: 4 }])),
    announcement: {
      findFirst: tx.announcement.findFirst,
      findUnique: jest.fn(() => Promise.resolve(row)),
      findUniqueOrThrow: jest.fn(() => Promise.resolve({ ...row, status: 'queued' })),
      update: jest.fn(() => Promise.resolve(row)),
    },
    administrator: { findUnique: jest.fn(() => Promise.resolve({ firstName: 'Daniel' })) },
    user: { count: jest.fn(() => Promise.resolve(12)) },
  };
  const producer = { announcement: jest.fn(() => Promise.resolve(options.queued ?? true)) };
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
    { admin: { refreshSecret: SECRET } } as never,
  );
  return { service, prisma, tx, producer, audit, mailer, content };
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
      expect.objectContaining({ action: 'sending an announcement to every candidate' }),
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
      data: { status: 'queued', confirmedAt: expect.any(Date) as unknown },
    });
    expect(producer.announcement).toHaveBeenCalledWith({ announcementId: ID });
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.notifications.announcement_sent',
        metadata: expect.objectContaining({ audience: 12, push: true, email: false }) as unknown,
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
      data: { status: 'failed', confirmedAt: null },
    });
  });
});
