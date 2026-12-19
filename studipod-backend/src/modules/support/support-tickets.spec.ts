import {
  agentName,
  candidateCanReply,
  hasUnreadReply,
  reopenUntil,
  SUPPORT_THREAD_RULES,
} from './support-tickets';

const AT = new Date('2026-12-19T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const ago = (ms: number) => new Date(AT.getTime() - ms);

describe('reopen window', () => {
  it('is 7 days from resolving or closing, and none while the ticket is worked on', () => {
    expect(SUPPORT_THREAD_RULES.reopenWindowMs).toBe(7 * DAY);
    expect(reopenUntil({ status: 'OPEN', resolvedAt: null, closedAt: null })).toBeNull();
    expect(reopenUntil({ status: 'RESOLVED', resolvedAt: AT, closedAt: null })).toEqual(
      new Date(AT.getTime() + 7 * DAY),
    );
    expect(reopenUntil({ status: 'CLOSED', resolvedAt: ago(DAY), closedAt: AT })).toEqual(
      new Date(AT.getTime() + 7 * DAY),
    );
    // Closed tickets from before closing was recorded fall back to when they were resolved.
    expect(reopenUntil({ status: 'CLOSED', resolvedAt: AT, closedAt: null })).toEqual(
      new Date(AT.getTime() + 7 * DAY),
    );
    expect(reopenUntil({ status: 'CLOSED', resolvedAt: null, closedAt: null })).toBeNull();
  });

  it('lets the candidate reply while open, waiting, or finished less than 7 days ago', () => {
    expect(candidateCanReply({ status: 'OPEN', resolvedAt: null, closedAt: null }, AT)).toBe(true);
    expect(
      candidateCanReply({ status: 'AWAITING_CANDIDATE', resolvedAt: null, closedAt: null }, AT),
    ).toBe(true);
    expect(
      candidateCanReply({ status: 'RESOLVED', resolvedAt: ago(6 * DAY), closedAt: null }, AT),
    ).toBe(true);
    expect(
      candidateCanReply({ status: 'RESOLVED', resolvedAt: ago(8 * DAY), closedAt: null }, AT),
    ).toBe(false);
    expect(
      candidateCanReply({ status: 'CLOSED', resolvedAt: null, closedAt: ago(7 * DAY) }, AT),
    ).toBe(true);
    expect(
      candidateCanReply({ status: 'CLOSED', resolvedAt: null, closedAt: ago(7 * DAY + 1) }, AT),
    ).toBe(false);
  });
});

describe('unread replies', () => {
  it('counts a support reply the candidate hasn’t opened since', () => {
    expect(hasUnreadReply({ lastAgentReplyAt: null, candidateReadAt: null })).toBe(false);
    expect(hasUnreadReply({ lastAgentReplyAt: AT, candidateReadAt: null })).toBe(true);
    expect(hasUnreadReply({ lastAgentReplyAt: AT, candidateReadAt: ago(1) })).toBe(true);
    expect(hasUnreadReply({ lastAgentReplyAt: ago(1), candidateReadAt: AT })).toBe(false);
  });
});

describe('agent names', () => {
  it('uses the display name, else the full name, never anything else', () => {
    expect(agentName({ displayName: ' Grace ', firstName: 'Grace', lastName: 'Hopper' })).toBe(
      'Grace',
    );
    expect(agentName({ displayName: null, firstName: 'Grace', lastName: 'Hopper' })).toBe(
      'Grace Hopper',
    );
    expect(agentName({ displayName: '  ', firstName: 'Grace', lastName: 'Hopper' })).toBe(
      'Grace Hopper',
    );
    expect(agentName(null)).toBe('StudiPod Support');
  });
});
