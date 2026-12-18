import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { NotificationsService } from './notifications.service';
import { REMINDER_RULE_DEFAULTS } from './reminder-rules';
import { ScheduledNoticeSender } from './scheduled-notice-sender';

function setup(claimed = 1) {
  const prisma = {
    scheduledNotice: { createMany: jest.fn(() => Promise.resolve({ count: claimed })) },
  };
  const notifications = { create: jest.fn(() => Promise.resolve(null)) };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const sender = new ScheduledNoticeSender(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    producer as unknown as NotificationsProducer,
  );
  return { sender, prisma, notifications, producer };
}

describe('ScheduledNoticeSender', () => {
  it('claims the occasion, writes the in-app notice and queues push and email', async () => {
    const { sender, prisma, notifications, producer } = setup();
    const ok = await sender.send(
      { userId: 'u1', key: 'exam.countdown', occasion: 'e1:2027-03:30', ref: { examId: 'e1' } },
      REMINDER_RULE_DEFAULTS,
    );
    expect(ok).toBe(true);
    expect(prisma.scheduledNotice.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'u1', key: 'exam.countdown', occasion: 'e1:2027-03:30' }],
      skipDuplicates: true,
    });
    expect(notifications.create).toHaveBeenCalledWith('u1', 'exam.countdown', { examId: 'e1' });
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'exam.countdown',
      userId: 'u1',
      ref: { examId: 'e1' },
      channels: ['push', 'email'],
    });
  });

  it('keeps the run’s time as when it was sent, when given', async () => {
    const { sender, prisma } = setup();
    const at = new Date('2030-01-02T10:00:00.000Z');
    await sender.send(
      {
        userId: 'u1',
        key: 'partner.new-on-exam',
        occasion: '2030-01-02',
        ref: { examId: 'e1', count: '1' },
        at,
      },
      REMINDER_RULE_DEFAULTS,
    );
    expect(prisma.scheduledNotice.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'u1', key: 'partner.new-on-exam', occasion: '2030-01-02', createdAt: at }],
      skipDuplicates: true,
    });
  });

  it('sends nothing when another run already claimed it (once only)', async () => {
    const { sender, notifications, producer } = setup(0);
    const ok = await sender.send(
      { userId: 'u1', key: 'account.finish-setup', occasion: 'first', ref: {} },
      REMINDER_RULE_DEFAULTS,
    );
    expect(ok).toBe(false);
    expect(notifications.create).not.toHaveBeenCalled();
    expect(producer.deliver).not.toHaveBeenCalled();
  });

  it('leaves out channels the rules turn off and channels asked to be left out', async () => {
    const { sender, producer } = setup();
    await sender.send(
      { userId: 'u1', key: 'account.weekly-summary', occasion: '2026-12-21', ref: {} },
      REMINDER_RULE_DEFAULTS,
    );
    expect(producer.deliver).toHaveBeenCalledWith(expect.objectContaining({ channels: ['email'] }));
    producer.deliver.mockClear();
    await sender.send(
      { userId: 'u1', key: 'account.finish-setup', occasion: 'first', ref: {}, without: ['email'] },
      REMINDER_RULE_DEFAULTS,
    );
    expect(producer.deliver).toHaveBeenCalledWith(expect.objectContaining({ channels: ['push'] }));
  });

  it('claims nothing when the notice is turned off', async () => {
    const { sender, prisma } = setup();
    const rules = {
      ...REMINDER_RULE_DEFAULTS,
      setup: { ...REMINDER_RULE_DEFAULTS.setup, availabilityNudge: false },
    };
    const ok = await sender.send(
      { userId: 'u1', key: 'account.availability-nudge', occasion: 'first', ref: {} },
      rules,
    );
    expect(ok).toBe(false);
    expect(prisma.scheduledNotice.createMany).not.toHaveBeenCalled();
  });
});
