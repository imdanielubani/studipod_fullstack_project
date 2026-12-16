import type { ConfigType } from '@nestjs/config';
import type { jwtConfig } from '../../config/jwt.config';
import type { PrismaService } from '../../database/prisma.service';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import {
  AccountSessionsService,
  deviceSessionView,
  orderDevices,
} from './account-sessions.service';

const NOW = new Date('2026-12-15T10:00:00Z');
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const SESSION_ID = '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f';

const row = (id: string, userAgent: string | null, minutesAgo: number) => ({
  id,
  userAgent,
  location: 'London, GB',
  createdAt: new Date('2026-12-01T09:00:00Z'),
  lastUsedAt: new Date(NOW.getTime() - minutesAgo * 60_000),
});

describe('deviceSessionView', () => {
  it('describes the device from its User-Agent and never includes an IP address', () => {
    const view = deviceSessionView(row('s2', IPHONE, 120), 's1', NOW);
    expect(view).toEqual({
      id: 's2',
      device: 'Safari on iPhone',
      kind: 'MOBILE',
      location: 'London, GB',
      signedInAt: '2026-12-01T09:00:00.000Z',
      lastActiveAt: '2026-12-15T08:00:00.000Z',
      isActiveNow: false,
      isCurrent: false,
    });
    expect(JSON.stringify(view)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });

  it('marks this device as active now', () => {
    const view = deviceSessionView(row('s1', MAC_CHROME, 14), 's1', NOW);
    expect(view).toMatchObject({ device: 'Chrome on macOS', isCurrent: true, isActiveNow: true });
    expect(view.lastActiveAt).toBe(NOW.toISOString());
  });
});

describe('orderDevices', () => {
  it('puts this device first, then the most recently used', () => {
    const views = [row('a', null, 300), row('b', IPHONE, 5), row('c', MAC_CHROME, 60)].map((r) =>
      deviceSessionView(r, 'c', NOW),
    );
    expect(orderDevices(views).map((view) => view.id)).toEqual(['c', 'b', 'a']);
    expect(views[0]?.device).toBe('Unknown device');
  });
});

describe('AccountSessionsService', () => {
  function setup(count = 1) {
    const prisma = {
      userSession: { updateMany: jest.fn(() => Promise.resolve({ count })) },
      pushSubscription: { deleteMany: jest.fn(() => Promise.resolve({ count: 1 })) },
    };
    const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
    const service = new AccountSessionsService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditLogService,
      { candidate: { sessionIdleTimeoutMs: 1 } } as unknown as ConfigType<typeof jwtConfig>,
    );
    return { service, prisma, audit };
  }

  it('won’t end the session making the request', async () => {
    await expect(setup().service.end('u1', SESSION_ID, SESSION_ID)).rejects.toMatchObject({
      code: 'CURRENT_SESSION',
    });
  });

  it('ends another session of this account only', async () => {
    const { service, prisma } = setup();
    await service.end('u1', 'current', SESSION_ID);
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SESSION_ID, userId: 'u1', revokedAt: null } }),
    );
    // That device stops getting push.
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: SESSION_ID, userId: 'u1' },
    });
  });

  it('says so when the device is already logged out or the id is not one', async () => {
    await expect(setup(0).service.end('u1', 'current', SESSION_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(setup().service.end('u1', 'current', 'not-a-uuid')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('logs out every other device and reports how many', async () => {
    const { service, prisma } = setup(3);
    await expect(service.endOthers('u1', 'current')).resolves.toEqual({ ended: 3 });
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', revokedAt: null, id: { not: 'current' } } }),
    );
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        OR: [{ session: { is: { revokedAt: { not: null } } } }, { sessionId: null }],
      },
    });
  });
});
