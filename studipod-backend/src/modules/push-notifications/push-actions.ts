import type { PushAction } from './push-sender';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SESSION_KEYS: ReadonlySet<string> = new Set([
  'session.reminder',
  'session.room-open',
  'session.partner-waiting',
]);
const MESSAGE_KEYS: ReadonlySet<string> = new Set([
  'message.received',
  'group.message',
  'group.mention',
]);

/**
 * The buttons a push shows under its text. They only open a page (the notification itself
 * opens `href` too): Reply opens the conversation, Join opens the session, View opens a
 * partner request. Ids come from the notification's own reference and must be UUIDs, so a
 * path is always one of the webapp's own.
 */
export function pushActionsFor(
  key: string,
  ref: Readonly<Record<string, string>>,
  href: string,
): PushAction[] {
  if (MESSAGE_KEYS.has(key) && href.startsWith('/messages/')) {
    return [{ action: 'reply', href }];
  }
  if (SESSION_KEYS.has(key) && typeof ref.sessionId === 'string' && UUID.test(ref.sessionId)) {
    return [{ action: 'join', href: `/sessions/${ref.sessionId}` }];
  }
  if (key.startsWith('partner.') && key.includes('request')) {
    return [{ action: 'view', href }];
  }
  return [];
}

/**
 * The push tag of grouped and per-person notices, so a later push replaces the earlier one
 * of the same thread only: a reaction per message, new members per group, a mention apart
 * from the group's messages, likes, comments and replies per post, likes on a comment per comment. Null for the usual tag (conversation, session, request …).
 */
export function eventPushTag(key: string, ref: Readonly<Record<string, string>>): string | null {
  if (key === 'message.reaction' && ref.messageId) return `reaction:${ref.messageId}`;
  if (key === 'group.mention' && ref.conversationId) return `mention:${ref.conversationId}`;
  // Feed activity: a later like, comment or reply replaces the earlier one on the same post.
  if ((key === 'feed.like' || key === 'feed.comment' || key === 'feed.reply') && ref.postId) {
    return `${key}:${ref.postId}`;
  }
  // Likes on a comment: one push per comment.
  if (key === 'feed.comment-like' && ref.commentId) return `${key}:${ref.commentId}`;
  if (key.startsWith('group.') && key !== 'group.message' && ref.groupId) {
    return `${key}:${ref.groupId}`;
  }
  return null;
}
