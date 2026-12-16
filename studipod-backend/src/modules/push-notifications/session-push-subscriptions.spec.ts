import {
  endedSessionsPushFilter,
  forgetPushOfEndedSessions,
  LIVE_SESSION_PUSH_FILTER,
} from './session-push-subscriptions';

describe('push subscriptions and sessions', () => {
  it('removes the browsers whose session ended, for this person only', async () => {
    const deleteMany = jest.fn(() => Promise.resolve({ count: 2 }));
    await expect(
      forgetPushOfEndedSessions({ pushSubscription: { deleteMany } }, 'u1', {
        includeUnlinked: false,
      }),
    ).resolves.toBe(2);
    expect(deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', OR: [{ session: { is: { revokedAt: { not: null } } } }] },
    });
  });

  it('also removes subscriptions saved before sessions were kept, when asked', () => {
    expect(endedSessionsPushFilter('u1', { includeUnlinked: true })).toEqual({
      userId: 'u1',
      OR: [{ session: { is: { revokedAt: { not: null } } } }, { sessionId: null }],
    });
  });

  it('only sends to browsers still signed in (or saved before sessions were kept)', () => {
    expect(LIVE_SESSION_PUSH_FILTER).toEqual({
      OR: [{ sessionId: null }, { session: { is: { revokedAt: null } } }],
    });
  });
});
