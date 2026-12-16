import type { PrismaService } from '../../database/prisma.service';
import type { PushSender } from './push-sender';
import { PushSubscriptionsService, TEST_PUSH } from './push-subscriptions.service';

const ENDPOINT = 'https://push.example.com/send/abc';
const KEYS = { p256dh: 'p256dh-key', auth: 'auth-key' };
const target = (id: string) => ({ id, endpoint: `${ENDPOINT}/${id}`, p256dh: 'p', auth: 'a' });

function setup({
  isAvailable = true,
  targets = [target('s1')],
  send = jest.fn(() => Promise.resolve('sent' as const)),
}: {
  isAvailable?: boolean;
  targets?: ReturnType<typeof target>[];
  send?: jest.Mock;
} = {}) {
  const prisma = {
    pushSubscription: {
      upsert: jest.fn(() => Promise.resolve({ id: 'row-1' })),
      findMany: jest.fn(() => Promise.resolve(targets)),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
  };
  const sender = { isAvailable: () => isAvailable, send };
  const service = new PushSubscriptionsService(
    prisma as unknown as PrismaService,
    sender as unknown as PushSender,
  );
  return { service, prisma, send };
}

describe('PushSubscriptionsService.subscribe', () => {
  it('links the subscription to the sign-in it was saved with', async () => {
    const { service, prisma } = setup({ targets: [] });
    await expect(
      service.subscribe('u1', { endpoint: ENDPOINT, keys: KEYS }, 'Chrome', 'session-1'),
    ).resolves.toEqual({ id: 'row-1' });
    const [args] = prisma.pushSubscription.upsert.mock.calls[0] as unknown as [
      { create: { sessionId: string }; update: { sessionId: string; userId: string } },
    ];
    expect(args.create.sessionId).toBe('session-1');
    // Sending it again from another sign-in moves it there (and to that account).
    expect(args.update).toMatchObject({ sessionId: 'session-1', userId: 'u1' });
  });

  it('refuses while push is not set up', async () => {
    await expect(
      setup({ isAvailable: false }).service.subscribe(
        'u1',
        { endpoint: ENDPOINT, keys: KEYS },
        null,
        's',
      ),
    ).rejects.toMatchObject({ code: 'notifications.push_unavailable' });
  });
});

describe('PushSubscriptionsService.sendTest', () => {
  it('sends the test words to this browser only, if it is still signed in', async () => {
    const { service, prisma, send } = setup();
    await expect(service.sendTest('u1', ENDPOINT)).resolves.toEqual({ sent: 1 });
    expect(prisma.pushSubscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'u1',
          endpoint: ENDPOINT,
          OR: [{ sessionId: null }, { session: { is: { revokedAt: null } } }],
        },
      }),
    );
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ id: 's1' }), TEST_PUSH);
    expect(TEST_PUSH.href).toBe('/settings/notifications');
    expect(TEST_PUSH.title).not.toContain('—');
  });

  it('sends to every browser of the account without an endpoint', async () => {
    const { service, send } = setup({ targets: [target('s1'), target('s2')] });
    await expect(service.sendTest('u1')).resolves.toEqual({ sent: 2 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('answers 404 when this browser has no subscription', async () => {
    await expect(setup({ targets: [] }).service.sendTest('u1', ENDPOINT)).rejects.toMatchObject({
      code: 'notifications.push_no_device',
    });
  });

  it('forgets a browser the push service says is gone', async () => {
    const { service, prisma } = setup({ send: jest.fn(() => Promise.resolve('gone')) });
    await expect(service.sendTest('u1', ENDPOINT)).rejects.toMatchObject({
      code: 'notifications.push_no_device',
    });
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: 's1' } });
  });

  it('answers 502 when every push service fails', async () => {
    const { service } = setup({ send: jest.fn(() => Promise.reject(new Error('down'))) });
    await expect(service.sendTest('u1', ENDPOINT)).rejects.toMatchObject({
      code: 'notifications.push_test_failed',
    });
  });

  it('answers 409 while push is not set up', async () => {
    await expect(setup({ isAvailable: false }).service.sendTest('u1')).rejects.toMatchObject({
      code: 'notifications.push_unavailable',
    });
  });
});
