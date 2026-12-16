import { announcementCounts, emptyCounts, nextAnnouncementAt } from './announcement-rules';

describe('announcement rules', () => {
  const now = new Date('2026-12-16T10:00:00.000Z');

  it('allows one announcement every 10 minutes', () => {
    expect(nextAnnouncementAt(null, now)).toBeNull();
    expect(nextAnnouncementAt(new Date('2026-12-16T09:55:00.000Z'), now)?.toISOString()).toBe(
      '2026-12-16T10:05:00.000Z',
    );
    expect(nextAnnouncementAt(new Date('2026-12-16T09:50:00.000Z'), now)).toBeNull();
  });

  it('counts push and email results per announcement, leaving out what is still sending', () => {
    const counts = announcementCounts([
      { id: 'a1', channel: 'push', status: 'delivered', n: 40 },
      { id: 'a1', channel: 'push', status: 'skipped', n: 3 },
      { id: 'a1', channel: 'email', status: 'failed', n: 1 },
      { id: 'a1', channel: 'email', status: 'sending', n: 9 },
      { id: 'a2', channel: 'inApp', status: 'delivered', n: 7 },
    ]);
    expect(counts.get('a1')).toEqual({
      inApp: 0,
      push: { delivered: 40, skipped: 3, failed: 0 },
      email: { delivered: 0, skipped: 0, failed: 1 },
    });
    expect(counts.has('a2')).toBe(false);
    expect(emptyCounts().push).toEqual({ delivered: 0, skipped: 0, failed: 0 });
  });
});
