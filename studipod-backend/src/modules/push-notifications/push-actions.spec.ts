import { eventPushTag, pushActionsFor } from './push-actions';

const SESSION_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

describe('pushActionsFor', () => {
  it('gives messages a Reply button that opens the conversation', () => {
    expect(pushActionsFor('message.received', {}, '/messages/c1')).toEqual([
      { action: 'reply', href: '/messages/c1' },
    ]);
    expect(pushActionsFor('group.message', {}, '/messages/c2')).toEqual([
      { action: 'reply', href: '/messages/c2' },
    ]);
  });

  it('gives a session reminder and an open room a Join button that opens the session', () => {
    for (const key of ['session.reminder', 'session.room-open']) {
      expect(pushActionsFor(key, { sessionId: SESSION_ID }, '/sessions')).toEqual([
        { action: 'join', href: `/sessions/${SESSION_ID}` },
      ]);
    }
  });

  it('never builds a path from an id that is not a UUID', () => {
    expect(pushActionsFor('session.reminder', { sessionId: '../../evil' }, '/sessions')).toEqual(
      [],
    );
    expect(pushActionsFor('message.received', {}, '/')).toEqual([]);
  });

  it('gives a partner request a View button, and nothing else gets one', () => {
    expect(pushActionsFor('partner.request-received', {}, '/partners?tab=requests')).toEqual([
      { action: 'view', href: '/partners?tab=requests' },
    ]);
    expect(pushActionsFor('session.accepted', { sessionId: SESSION_ID }, '/sessions')).toEqual([]);
    expect(pushActionsFor('moderation.notice', {}, '/settings/account-standing')).toEqual([]);
  });
});

describe('eventPushTag', () => {
  it('keeps one push per post for likes, comments and replies, each kind apart', () => {
    expect(eventPushTag('feed.like', { postId: 'p1', actorId: 'a' })).toBe('feed.like:p1');
    expect(eventPushTag('feed.comment', { postId: 'p1', commentId: 'c1' })).toBe('feed.comment:p1');
    expect(eventPushTag('feed.reply', { postId: 'p1', commentId: 'c2' })).toBe('feed.reply:p1');
    expect(eventPushTag('feed.comment-like', { postId: 'p1', commentId: 'c3' })).toBe(
      'feed.comment-like:c3',
    );
    expect(eventPushTag('feed.comment-like', { postId: 'p1' })).toBeNull();
    expect(eventPushTag('feed.like', {})).toBeNull();
    expect(eventPushTag('feed.removed', { postId: 'p1' })).toBeNull();
  });
});
