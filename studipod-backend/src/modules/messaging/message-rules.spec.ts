import {
  cantMessageReason,
  cleanText,
  deliveryStatus,
  policyAllowsRequest,
  requestState,
  unreadCount,
} from './message-rules';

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

describe('message requests', () => {
  const stranger = {
    restricted: false,
    blockedEitherWay: false,
    partnerActive: true,
    connected: false,
  };
  const request = { fromMe: true, isSent: false, isAllowed: true };

  it('allows the one message, then both wait for the answer', () => {
    expect(cantMessageReason({ ...stranger, request })).toBeNull();
    expect(cantMessageReason({ ...stranger, request: { ...request, isSent: true } })).toBe(
      'requestPending',
    );
    expect(cantMessageReason({ ...stranger, request: { ...request, fromMe: false } })).toBe(
      'requestPending',
    );
  });

  it('refuses the first message when their setting no longer allows it', () => {
    expect(cantMessageReason({ ...stranger, request: { ...request, isAllowed: false } })).toBe(
      'notConnected',
    );
  });

  it('still puts a restriction and a block before the request', () => {
    expect(cantMessageReason({ ...stranger, restricted: true, request })).toBe('restricted');
    expect(cantMessageReason({ ...stranger, blockedEitherWay: true, request })).toBe('unavailable');
  });

  it('shows the requester a deleted request as still sent', () => {
    const declined = { requesterId: 'a', requestedAt: AT, acceptedAt: null, declinedAt: AT };
    expect(requestState(declined, 'a', false)).toBe('sent');
    expect(requestState(declined, 'b', false)).toBe('declined');
    expect(requestState({ ...declined, declinedAt: null }, 'b', false)).toBe('received');
  });

  it('ends once accepted, once they are partners, or when nobody asked', () => {
    const asked = { requesterId: 'a', requestedAt: AT, acceptedAt: null, declinedAt: null };
    expect(requestState({ ...asked, acceptedAt: AT }, 'b', false)).toBeNull();
    expect(requestState(asked, 'b', true)).toBeNull();
    expect(requestState({ ...asked, requesterId: null }, 'b', false)).toBeNull();
  });

  it('shows the other person nothing until the message is sent', () => {
    const opened = { requesterId: 'a', requestedAt: null, acceptedAt: null, declinedAt: null };
    expect(requestState(opened, 'a', false)).toBe('sent');
    expect(requestState(opened, 'b', false)).toBeNull();
  });

  it('follows "Who can message you"', () => {
    expect(policyAllowsRequest('everyone', { studyGroup: false })).toBe(true);
    expect(policyAllowsRequest('partnersGroups', { studyGroup: false })).toBe(false);
    expect(policyAllowsRequest('partnersGroups', { studyGroup: true })).toBe(true);
    expect(policyAllowsRequest('partners', { studyGroup: true })).toBe(false);
  });
});
