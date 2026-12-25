import type { PrismaService } from '../../../database/prisma.service';
import type { RealtimePublisher } from '../../../websocket/realtime-publisher';
import { AdminBell } from './admin-bell.service';

function setup(
  options: { holders?: string[]; unread?: Record<string, number>; fail?: boolean } = {},
) {
  const prisma = {
    administrator: {
      findMany: jest.fn(() =>
        options.fail
          ? Promise.reject(new Error('down'))
          : Promise.resolve((options.holders ?? []).map((id) => ({ id }))),
      ),
    },
    adminNotification: {
      createManyAndReturn: jest.fn(
        (args: { data: { administratorId: string; title: string; body: string }[] }) =>
          Promise.resolve(
            args.data.map((row, index) => ({
              id: `n${index}`,
              administratorId: row.administratorId,
            })),
          ),
      ),
      groupBy: jest.fn(() =>
        Promise.resolve(
          Object.entries(options.unread ?? {}).map(([administratorId, all]) => ({
            administratorId,
            _count: { _all: all },
          })),
        ),
      ),
      findFirst: jest.fn((): Promise<object | null> => Promise.resolve(null)),
      findMany: jest.fn((): Promise<object[]> => Promise.resolve([])),
      update: jest.fn(() => Promise.resolve({})),
      updateMany: jest.fn(() => Promise.resolve({ count: 2 })),
      count: jest.fn(() => Promise.resolve(0)),
    },
  };
  const realtime = {
    adminNotificationCreated: jest.fn(),
    adminNotificationRead: jest.fn(),
  };
  const bell = new AdminBell(
    prisma as unknown as PrismaService,
    realtime as unknown as RealtimePublisher,
  );
  return { bell, prisma, realtime };
}

describe('AdminBell', () => {
  it('notifies only active holders of the permission, once each, with a live event', async () => {
    const { bell, prisma, realtime } = setup({
      holders: ['a1', 'a2', 'a1'],
      unread: { a1: 3, a2: 1 },
    });
    const sent = await bell.notifyHolders('resources.view', {
      type: 'resource.added',
      title: 'New resource from Amara Nwosu',
      body: 'Sepsis notes, for PLAB 1.',
      link: '/resources/r1',
    });
    expect(sent).toBe(2);
    expect(prisma.administrator.findMany).toHaveBeenCalledWith({
      where: {
        status: 'ACTIVE',
        removedAt: null,
        roles: {
          some: { role: { permissions: { some: { permission: { key: 'resources.view' } } } } },
        },
      },
      select: { id: true },
    });
    expect(realtime.adminNotificationCreated).toHaveBeenCalledWith('a1', 'n0', 3);
    expect(realtime.adminNotificationCreated).toHaveBeenCalledWith('a2', 'n1', 1);
  });

  it('cuts long titles and never fails the caller', async () => {
    const { bell, prisma } = setup({ holders: ['a1'] });
    await bell.notifyHolders('resources.view', { type: 't', title: 'x'.repeat(200) });
    const [args] = prisma.adminNotification.createManyAndReturn.mock.calls[0] as unknown as [
      { data: { title: string; body: string; link: string | null }[] },
    ];
    expect(args.data[0]?.title).toHaveLength(120);
    expect(args.data[0]?.body).toBe('');
    expect(args.data[0]?.link).toBeNull();

    const broken = setup({ fail: true });
    await expect(
      broken.bell.notifyHolders('resources.view', { type: 't', title: 'Hello' }),
    ).resolves.toBe(0);
  });

  it('sends nothing when nobody holds the permission', async () => {
    const { bell, prisma } = setup({ holders: [] });
    expect(await bell.notifyHolders('resources.view', { type: 't', title: 'Hello' })).toBe(0);
    expect(prisma.adminNotification.createManyAndReturn).not.toHaveBeenCalled();
  });

  it('marks only the administrator’s own notice read and sends the new count', async () => {
    const { bell, prisma, realtime } = setup();
    expect(await bell.markRead('a1', 'n1')).toBeNull();
    prisma.adminNotification.findFirst.mockResolvedValueOnce({ readAt: null });
    prisma.adminNotification.count.mockResolvedValueOnce(4);
    expect(await bell.markRead('a1', 'n1')).toBe(4);
    const [update] = prisma.adminNotification.update.mock.calls[0] as unknown as [
      { where: { id: string }; data: { readAt: unknown } },
    ];
    expect(update.where).toEqual({ id: 'n1' });
    expect(update.data.readAt).toBeInstanceOf(Date);
    expect(realtime.adminNotificationRead).toHaveBeenCalledWith('a1', 4);
  });

  it('marks all read and lists newest first with a cursor', async () => {
    const { bell, prisma, realtime } = setup();
    expect(await bell.markAllRead('a1')).toBe(0);
    expect(realtime.adminNotificationRead).toHaveBeenCalledWith('a1', 0);
    const at = new Date('2026-12-25T10:00:00.000Z');
    prisma.adminNotification.findMany.mockResolvedValueOnce([
      { id: 'n3', type: 't', title: 'A', body: '', link: null, readAt: null, createdAt: at },
      { id: 'n2', type: 't', title: 'B', body: '', link: null, readAt: at, createdAt: at },
    ]);
    const page = await bell.list('a1', undefined, 1);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe('n3');
    expect(page.items[0]).toMatchObject({ id: 'n3', readAt: null });
  });
});
