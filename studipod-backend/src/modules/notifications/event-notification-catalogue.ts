import type { CatalogueEntry, TemplateCopy } from './notification-catalogue';

// Notices about things people do to each other: study group membership (removed, roles,
// owner, deleted, new members), @mentions and reactions in Messages, a partner waiting in the
// session room, a partner request about to expire, and likes, comments and replies on Feed
// posts and reels, and likes on Feed comments. Part of NOTIFICATION_CATALOGUE; kept
// here so the main catalogue stays readable. Type-only imports: no import cycle at runtime.

const both = (title: string, body: string, push?: TemplateCopy) => ({
  inApp: { title, body },
  push: push ?? { title, body },
});

/** Grouped notices: people acting within the window share one notice and one push. */
export const GROUPED_NOTICE_KEYS: ReadonlySet<string> = new Set([
  'group.member-joined',
  'message.reaction',
  'feed.like',
  'feed.comment-like',
]);

/** Feed activity: someone liked, commented on or replied to what you shared, or liked your comment. */
export const FEED_ACTIVITY_KEYS = [
  'feed.like',
  'feed.comment',
  'feed.reply',
  'feed.comment-like',
] as const;
export type FeedActivityKey = (typeof FEED_ACTIVITY_KEYS)[number];

export const EVENT_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'group.removed',
    group: 'groups',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Removed from a group',
    sentWhen:
      'The group admin, a moderator or StudiPod removes you from a study group. The words never name who did it.',
    emailTemplate: 'candidate.group-removed',
    defaults: both(
      'Removed from a study group',
      'You were removed from {{groupName}}. You can still join other groups.',
    ),
    fallbackBody: 'You were removed from a study group.',
  },
  {
    key: 'group.made-moderator',
    group: 'groups',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Made a moderator',
    sentWhen: 'The admin of a study group makes you a moderator.',
    emailTemplate: null,
    defaults: both(
      'You’re a moderator now',
      'You’re now a moderator of {{groupName}}. You can invite people and remove members.',
    ),
    fallbackBody: 'You’re now a moderator of a study group.',
  },
  {
    key: 'group.no-longer-moderator',
    group: 'groups',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'No longer a moderator',
    sentWhen:
      'The admin of a study group makes you a member again. Invitations you sent and nobody answered are withdrawn.',
    emailTemplate: null,
    defaults: both(
      'You’re no longer a moderator',
      'You’re a member of {{groupName}} again. Invitations you sent were withdrawn.',
    ),
    fallbackBody: 'You’re a member of a study group again.',
  },
  {
    key: 'group.made-owner',
    group: 'groups',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Made the group admin',
    sentWhen: 'The group admin hands a study group on to you, or StudiPod makes you its admin.',
    emailTemplate: 'candidate.group-owner',
    defaults: both(
      'You’re a study group admin now',
      'You’re now the admin of {{groupName}}. You can edit it, choose moderators and invite people.',
    ),
    fallbackBody: 'You’re now the admin of a study group.',
  },
  {
    key: 'group.deleted',
    group: 'groups',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Group deleted',
    sentWhen:
      'The group admin or StudiPod deletes a study group you are in. Never to the person who deleted it.',
    emailTemplate: 'candidate.group-deleted',
    defaults: both('Study group deleted', '{{groupName}} was deleted and its chat is closed.'),
    fallbackBody: 'A study group you were in was deleted.',
  },
  {
    key: 'group.member-joined',
    group: 'groups',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'New group member',
    sentWhen:
      'Someone joins a study group where you’re the admin or a moderator, or accepts its invitation. People joining within an hour share one notice and one push per group.',
    emailTemplate: null,
    defaults: both('New member in {{groupName}}', '{{partnerName}} joined {{groupName}}.'),
    fallbackBody: 'Someone joined your study group.',
  },
  {
    key: 'group.mention',
    group: 'messages',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Mentioned in a group',
    sentWhen:
      'Someone mentions you with @ in a study group chat. Sent instead of the new group message notice, even when you muted the group. One in-app notice per group until you read it.',
    emailTemplate: null,
    defaults: both('{{partnerName}} mentioned you in {{groupName}}', '{{messagePreview}}', {
      title: '{{groupName}}',
      body: '{{partnerName}} mentioned you: {{messagePreview}}',
    }),
    fallbackBody: 'Open the group chat to read it.',
  },
  {
    key: 'session.partner-waiting',
    group: 'sessions',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Partner waiting in the room',
    sentWhen:
      'Someone joined the room of your booked session and you haven’t joined 2 minutes after the start. Once per session.',
    emailTemplate: null,
    defaults: both(
      '{{partnerName}} is waiting for you',
      '{{sessionTitle}} has started and {{partnerName}} is in the room. Join now.',
    ),
    fallbackBody: 'Your partner is waiting in the room.',
  },
  {
    key: 'partner.request-expiring',
    group: 'partners',
    channels: ['inApp', 'push', 'email'],
    isAlwaysOn: false,
    name: 'Partner request expiring',
    sentWhen:
      'A partner request you haven’t answered expires in 24 hours. Once per request; never between people who blocked each other.',
    emailTemplate: 'candidate.partner-request-expiring',
    defaults: both(
      'Partner request expires soon',
      '{{partnerName}}’s request expires tomorrow. Accept or decline it in Find partners.',
    ),
    fallbackBody: 'Open Find partners › Requests to answer.',
  },
  {
    key: 'message.reaction',
    group: 'messages',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Reaction to your message',
    sentWhen:
      'Someone reacts to your message. Reactions to one message within an hour share one notice and one push. Never your own reactions or between people who blocked each other; muted conversations get the in-app notice only.',
    emailTemplate: null,
    defaults: both('{{partnerName}} reacted to your message', '{{reaction}} {{messagePreview}}', {
      title: '{{partnerName}} reacted {{reaction}}',
      body: '{{messagePreview}}',
    }),
    fallbackBody: 'Open the conversation to see it.',
  },
  {
    key: 'feed.like',
    group: 'feed',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Like on your post',
    sentWhen:
      'Someone likes your post or reel. Likes on one post within an hour share one notice and one push, and each person counts once however often they like it again. Never between people who blocked each other.',
    emailTemplate: null,
    defaults: both('{{partnerName}} liked your {{feedItem}}', '{{postPreview}}'),
    fallbackBody: 'Open it to see who liked it.',
  },
  {
    key: 'feed.comment',
    group: 'feed',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Comment on your post',
    sentWhen:
      'Someone comments on your post or reel, or replies to a comment on it. Never your own comments or between people who blocked each other.',
    emailTemplate: null,
    defaults: both('{{partnerName}} commented on your {{feedItem}}', '{{commentPreview}}'),
    fallbackBody: 'Open it to read the comments.',
  },
  {
    key: 'feed.reply',
    group: 'feed',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Reply to your comment',
    sentWhen:
      'Someone replies to your comment on a post or reel. Sent instead of the comment notice when it is also your post, so one reply is one notice.',
    emailTemplate: null,
    defaults: both('{{partnerName}} replied to your comment', '{{commentPreview}}'),
    fallbackBody: 'Open the post to read the reply.',
  },
  {
    key: 'feed.comment-like',
    group: 'feed',
    channels: ['inApp', 'push'],
    isAlwaysOn: false,
    name: 'Like on your comment',
    sentWhen:
      'Someone likes your comment or reply on a post or reel. Likes on one comment within an hour share one notice and one push, and each person counts once however often they like it again. Never your own likes or between people who blocked each other.',
    emailTemplate: null,
    defaults: both('{{partnerName}} liked your comment', '{{commentPreview}}'),
    fallbackBody: 'Open the post to see your comment.',
  },
];

const FEED_ACTIVITY: ReadonlySet<string> = new Set(FEED_ACTIVITY_KEYS);

/** Where the notices above open in the webapp, or null for the usual rules. */
export function eventHrefFor(key: string, data: Readonly<Record<string, unknown>>): string | null {
  if (key === 'group.removed' || key === 'group.deleted') return '/groups';
  const conversationId = typeof data.conversationId === 'string' ? data.conversationId : null;
  if ((key === 'group.mention' || key === 'message.reaction') && conversationId) {
    return `/messages/${conversationId}`;
  }
  if (key === 'session.partner-waiting' && typeof data.sessionId === 'string') {
    return `/sessions/${data.sessionId}`;
  }
  if (key === 'partner.request-expiring') return '/partners?tab=requests';
  if (FEED_ACTIVITY.has(key)) return feedItemHref(data);
  return null;
}

/**
 * A post opens on its own page and a reel in Reels; the Feed when the id is missing. Notices
 * about a comment (a comment, a reply, a like on a comment) carry it, so the page scrolls to it.
 */
function feedItemHref(data: Readonly<Record<string, unknown>>): string {
  const postId = typeof data.postId === 'string' ? encodeURIComponent(data.postId) : null;
  if (!postId) return '/feed';
  const commentId =
    typeof data.commentId === 'string' && data.commentId.length > 0
      ? encodeURIComponent(data.commentId)
      : null;
  if (data.feedKind === 'reel') {
    return commentId
      ? `/feed/reels?reel=${postId}&comment=${commentId}`
      : `/feed/reels?reel=${postId}`;
  }
  return commentId ? `/feed/posts/${postId}?comment=${commentId}` : `/feed/posts/${postId}`;
}
