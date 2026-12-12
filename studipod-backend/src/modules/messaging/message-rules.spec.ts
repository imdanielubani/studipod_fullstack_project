import { cantMessageReason, cleanText, deliveryStatus, unreadCount } from './message-rules';

const AT = new Date('2026-12-12T10:00:00.000Z');
const later = (minutes: number) => new Date(AT.getTime() + minutes * 60_000);

describe('message ticks', () => {
  it('moves from sent to delivered to seen', () => {
    expect(deliveryStatus({ deliveredAt: null, seenAt: null })).toBe('sent');
    expect(deliveryStatus({ deliveredAt: AT, seenAt: null })).toBe('delivered');
    expect(deliveryStatus({ deliveredAt: AT, seenAt: later(1) })).toBe('seen');
  });
});

describe('who can write', () => {
  const ok = { restricted: false, blockedEitherWay: false, partnerActive: true, connected: true };

  it('lets connected partners write', () => {
    expect(cantMessageReason(ok)).toBeNull();
  });

  it('explains a restriction first, then hides blocks as unavailable', () => {
    expect(cantMessageReason({ ...ok, restricted: true, blockedEitherWay: true })).toBe(
      'restricted',
    );
    expect(cantMessageReason({ ...ok, blockedEitherWay: true, connected: false })).toBe(
      'unavailable',
    );
    expect(cantMessageReason({ ...ok, partnerActive: false })).toBe('unavailable');
    expect(cantMessageReason({ ...ok, connected: false })).toBe('notConnected');
  });
});

describe('unread', () => {
  it('counts the other person’s messages after the last read', () => {
    const incoming = [{ createdAt: AT }, { createdAt: later(5) }, { createdAt: later(9) }];
    expect(unreadCount(incoming, null)).toBe(3);
    expect(unreadCount(incoming, later(5))).toBe(1);
    expect(unreadCount(incoming, later(10))).toBe(0);
  });
});

describe('text', () => {
  it('trims and rejects empty or too long text', () => {
    expect(cleanText('  hello ', 10)).toBe('hello');
    expect(cleanText('   ', 10)).toBeNull();
    expect(cleanText('x'.repeat(11), 10)).toBeNull();
  });
});
