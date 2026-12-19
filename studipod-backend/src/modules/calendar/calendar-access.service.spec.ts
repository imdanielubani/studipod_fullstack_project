import type { ConfigType } from '@nestjs/config';
import type { authConfig } from '../../config/auth.config';
import type { PrismaService } from '../../database/prisma.service';
import type { CalendarConnection } from '../../database/prisma/generated/client';
import { CalendarAccess, CalendarConnectionBroken } from './calendar-access.service';
import type { CalendarNotices } from './calendar-notices';
import type { CalendarProviders } from './calendar-providers';
import { CalendarTokenCipher, tokenOwner } from './calendar-token-cipher';
import { CalendarProviderError } from './providers/calendar-provider';

const KEY = Buffer.alloc(32, 3).toString('base64');
const NOW = new Date('2026-12-19T10:00:00Z');
const cipher = new CalendarTokenCipher(KEY);
const owner = tokenOwner('u1', 'google');

function setup({ expiresAt = new Date(NOW.getTime() + 3_600_000), statusChanged = 1 } = {}) {
  const connection = {
    id: 'c1',
    userId: 'u1',
    provider: 'GOOGLE',
    status: 'CONNECTED',
    accessToken: cipher.encrypt('old-access', owner),
    accessTokenExpiresAt: expiresAt,
    refreshToken: cipher.encrypt('the-refresh', owner),
  } as unknown as CalendarConnection;
  const refresh = jest.fn(() =>
    Promise.resolve({
      accessToken: 'new-access',
      refreshToken: null,
      expiresAt: new Date(NOW.getTime() + 3_600_000),
      scope: '',
    }),
  );
  const prisma = {
    calendarConnection: {
      update: jest.fn(({ data }: { data: Partial<CalendarConnection> }) =>
        Promise.resolve({ ...connection, ...data }),
      ),
      updateMany: jest.fn(() => Promise.resolve({ count: statusChanged })),
    },
  };
  const notices = { syncStopped: jest.fn(() => Promise.resolve()) };
  const providers = { get: () => ({ refresh }) };
  const access = new CalendarAccess(
    { twoStepEncryptionKey: KEY } as ConfigType<typeof authConfig>,
    prisma as unknown as PrismaService,
    providers as unknown as CalendarProviders,
    notices as unknown as CalendarNotices,
  );
  return { access, connection, refresh, prisma, notices };
}

describe('CalendarAccess.withToken', () => {
  it('uses the stored access token while it is fresh', async () => {
    const { access, connection, refresh } = setup();
    const seen = await access.withToken({ connection }, (token) => Promise.resolve(token), NOW);
    expect(seen).toBe('old-access');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refreshes a token about to run out and keeps the refreshed one for the next call', async () => {
    const { access, connection, refresh, prisma } = setup({
      expiresAt: new Date(NOW.getTime() + 30_000),
    });
    const ref = { connection };
    expect(await access.withToken(ref, (token) => Promise.resolve(token), NOW)).toBe('new-access');
    expect(refresh).toHaveBeenCalledWith('the-refresh');
    // The old refresh token is kept when the provider doesn't send a new one.
    const saved = prisma.calendarConnection.update.mock.calls[0]?.[0] as {
      data: { refreshToken: string; accessToken: string };
    };
    expect(cipher.decrypt(saved.data.refreshToken, owner)).toBe('the-refresh');
    expect(saved.data.accessToken).not.toContain('new-access');
    expect(await access.withToken(ref, (token) => Promise.resolve(token), NOW)).toBe('new-access');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes once and tries again when the provider refuses the token', async () => {
    const { access, connection, refresh } = setup();
    const call = jest
      .fn<Promise<string>, [string]>()
      .mockRejectedValueOnce(new CalendarProviderError('unauthorized', '401'))
      .mockImplementation((token) => Promise.resolve(token));
    expect(await access.withToken({ connection }, call, NOW)).toBe('new-access');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('breaks the connection when the refresh token was revoked, telling the candidate once', async () => {
    const { access, connection, refresh, notices, prisma } = setup({
      expiresAt: new Date(NOW.getTime() - 1),
    });
    refresh.mockRejectedValueOnce(new CalendarProviderError('revoked', 'invalid_grant'));
    await expect(
      access.withToken({ connection }, () => Promise.resolve('x'), NOW),
    ).rejects.toBeInstanceOf(CalendarConnectionBroken);
    expect(prisma.calendarConnection.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'c1', status: 'CONNECTED' } }),
    );
    expect(notices.syncStopped).toHaveBeenCalledWith('u1', 'google');
  });

  it('doesn’t tell the candidate again when it was already broken', async () => {
    const { access, connection, notices } = setup({ statusChanged: 0 });
    await access.markBroken(connection, NOW);
    expect(notices.syncStopped).not.toHaveBeenCalled();
  });

  it('passes outages on, so the job is retried', async () => {
    const { access, connection, notices } = setup();
    await expect(
      access.withToken(
        { connection },
        () => Promise.reject(new CalendarProviderError('retry', '503')),
        NOW,
      ),
    ).rejects.toMatchObject({ failure: 'retry' });
    expect(notices.syncStopped).not.toHaveBeenCalled();
  });
});
