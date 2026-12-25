import type { ApiSession } from '@/features/sessions/api';
import { lastSeenOf } from '@/lib/presence/presence-status';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { formatClockAt } from '@/lib/utilities/clock';

import type {
  ConversationGroup,
  ConversationView,
  MessageSender,
  MessagesPerson,
  MessageView,
} from '../api';
import {
  ME,
  isKnownPerson,
  registerMessagePeople,
  type Conversation,
  type Invite,
  type InviteStatus,
  type Person,
  type GroupDetails,
  type ThreadItem,
} from './sample-messages';
import { localDayParts, numericDay } from '@/lib/utilities/date-preferences';

/**
 * Turns the Messages API's answers into the shapes the Messages screens draw, in the
 * device's time zone and en-GB dates (in the date format chosen in Settings).
 */

const DAY_MS = 86_400_000;
const LOCALE = 'en-GB';

/** "4:33 PM" on the device clock. */
export function clockOf(ms: number): string {
  return formatClockAt(new Date(ms));
}

function startOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Whole days between two moments' calendar days (0 = the same day). */
function daysApart(earlier: number, later: number): number {
  return Math.round((startOfDay(later) - startOfDay(earlier)) / DAY_MS);
}

export type DayWords = { today: string; yesterday: string };

/**
 * The list's time: "4:33 PM" today, then "Yesterday", "Fri" this week, then "4 Nov" (or "04/11"
 * in the numeric date formats).
 */
export function listTimeOf(ms: number, now: number, words: DayWords): string {
  const days = daysApart(ms, now);
  if (days <= 0) return clockOf(ms);
  if (days === 1) return words.yesterday;
  if (days < 7) return new Intl.DateTimeFormat(LOCALE, { weekday: 'short' }).format(ms);
  return (
    numericDay(localDayParts(new Date(ms)), { withYear: false }) ??
    new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(ms)
  );
}

// "Last seen …" words are shared with Find partners (Home, cards, profile, My partners).
export { lastSeenOf };

/**
 * A partner from the API as the Messages screens show people. Online status shows only when
 * the API shares it (both of you show yours, and neither blocked the other).
 */
export function toMessagesPerson(partner: MessagesPerson, now: number = Date.now()): Person {
  const presence = partner.presence;
  const parsed = presence?.lastSeenAt ? Date.parse(presence.lastSeenAt) : Number.NaN;
  const lastSeenAt = Number.isNaN(parsed) ? null : parsed;
  return {
    id: partner.id,
    name: partner.fullName,
    firstName: partner.firstName,
    initials: partner.initials,
    tone: toneFor(partner.id),
    photoUrl: partner.avatarUrl,
    profession: partner.profession ?? '',
    city: partner.city ?? '',
    isOnline: presence?.isOnline ?? false,
    lastSeen: lastSeenAt === null ? '' : lastSeenOf(lastSeenAt, now),
    lastSeenMs: lastSeenAt,
    // Shared (neither of you hides it): online, last seen, or "Offline" when never seen.
    hasPresence: presence !== null,
    profileId: partner.id,
  };
}

/**
 * A group member from a message's sender. People already known (a partner, with their
 * online status) keep what is known about them.
 */
export function registerSenders(senders: readonly (MessageSender | null | undefined)[]): void {
  const people = senders.flatMap((sender) =>
    sender && !isKnownPerson(sender.id)
      ? [
          toMessagesPerson({
            ...sender,
            profession: null,
            city: null,
            presence: null,
          }),
        ]
      : [],
  );
  if (people.length > 0) registerMessagePeople(people);
}

/** A group chat's group as the Messages screens show it, keeping members already loaded. */
function toGroupDetails(group: ConversationGroup, before: GroupDetails | undefined): GroupDetails {
  return {
    name: group.name,
    initials: group.initials,
    tone: toneFor(group.id),
    memberIds: before?.memberIds ?? [],
    moderatorId: before?.moderatorId ?? '',
    about: before?.about ?? '',
    createdBy: before?.createdBy ?? '',
    ...(before?.roles ? { roles: before.roles } : {}),
    groupId: group.id,
    memberCount: group.memberCount,
    myRole: group.myRole,
    isSuspended: group.status === 'suspended',
  };
}

/**
 * The list from the API. Messages already loaded for a conversation stay until its thread
 * loads again. `blockedIds`: people you blocked (Unblock shows for them).
 */
export function mapConversations(
  views: readonly ConversationView[],
  previous: readonly Conversation[],
  blockedIds: ReadonlySet<string>,
  now: number = Date.now(),
  words: DayWords = { today: 'Today', yesterday: 'Yesterday' },
): Conversation[] {
  registerMessagePeople(
    views.flatMap((view) => (view.partner ? [toMessagesPerson(view.partner, now)] : [])),
  );
  registerSenders(views.map((view) => view.lastMessage?.sender));
  return views.map((view) => {
    const before = previous.find((entry) => entry.id === view.id);
    const updatedAt = Date.parse(view.updatedAt);
    const group = view.kind === 'group' && view.group ? view.group : null;
    return {
      id: view.id,
      kind: group ? 'group' : 'direct',
      ...(group
        ? { group: toGroupDetails(group, before?.group) }
        : { personId: view.partner?.id ?? '' }),
      items: before?.items ?? [],
      isLoaded: before?.isLoaded ?? false,
      ...(before?.hasOlder ? { hasOlder: true } : {}),
      // "… is typing" lasts until its own timer ends, whatever the list says meanwhile.
      ...(before?.typing ? { typing: before.typing } : {}),
      updatedAt,
      timeLabel: listTimeOf(updatedAt, now, words),
      unread: view.unreadCount,
      isNewPartner: view.isNewPartner,
      // Only unread messages count with the API, so a new partner isn't unread by itself.
      hasOpened: true,
      isMarkedUnread: view.isMarkedUnread,
      isArchived: view.isArchived,
      isMuted: view.isMuted,
      isBlocked: view.partner ? blockedIds.has(view.partner.id) : false,
      summary: view.lastMessage
        ? {
            text: view.lastMessage.text,
            fromMe: view.lastMessage.fromMe,
            ...(view.lastMessage.isDeleted ? { isDeleted: true } : {}),
            ...(view.lastMessage.attachment ? { attachment: view.lastMessage.attachment } : {}),
            ...(view.lastMessage.sender
              ? { senderFirstName: view.lastMessage.sender.firstName }
              : {}),
            ...(view.lastMessage.senderBlockedByYou ? { isFromBlocked: true } : {}),
            ...(view.lastMessage.isSharedPost ? { isSharedPost: true } : {}),
            ...(view.lastMessage.isSharedProfile ? { isSharedProfile: true } : {}),
            ...(view.lastMessage.isStoryReply ? { isStoryReply: true } : {}),
          }
        : null,
      cantMessage: view.cantMessageReason,
      request: view.request,
    };
  });
}

/**
 * A thread's messages from the API, oldest first. Messages still being sent or that
 * failed, and notes written here, stay in place by their time.
 */
export function mapMessages(
  views: readonly MessageView[],
  previous: readonly ThreadItem[],
  partnerId: string,
): ThreadItem[] {
  // Group chats name each message's sender; one-to-one messages are from the partner.
  registerSenders(views.flatMap((view) => [view.sender, view.replyTo?.sender]));
  const fromApi: ThreadItem[] = views.map((view) => {
    const at = Date.parse(view.at);
    const sender = view.sender ?? null;
    return {
      kind: 'text',
      id: view.id,
      from: view.fromMe ? ME : (sender?.id ?? partnerId),
      ...(!view.fromMe && sender?.role ? { role: sender.role } : {}),
      text: view.text ?? '',
      time: clockOf(at),
      at,
      ...(view.fromMe && view.status ? { status: view.status } : {}),
      ...(view.isRemoved ? { isRemoved: true } : {}),
      ...(view.isDeleted ? { isDeleted: true } : {}),
      ...(view.editedAt ? { isEdited: true } : {}),
      ...(view.attachment ? { attachment: view.attachment } : {}),
      ...(view.sharedPost
        ? { sharedPost: { postId: view.sharedPost.id, card: view.sharedPost } }
        : {}),
      ...(view.sharedProfile ? { sharedProfile: view.sharedProfile } : {}),
      ...(view.story ? { story: view.story } : {}),
      ...(view.replyTo
        ? {
            replyTo: {
              id: view.replyTo.id,
              from: view.replyTo.fromMe ? ME : (view.replyTo.sender?.id ?? partnerId),
              text: view.replyTo.text,
              ...(view.replyTo.attachment ? { attachment: view.replyTo.attachment } : {}),
              ...(view.replyTo.isRemoved ? { isRemoved: true } : {}),
              ...(view.replyTo.isDeleted ? { isDeleted: true } : {}),
            },
          }
        : {}),
      ...(view.reactions.length > 0 ? { reactions: view.reactions } : {}),
      ...(view.mentions && view.mentions.length > 0 ? { mentions: view.mentions } : {}),
      ...(!view.fromMe && view.senderBlockedByYou ? { isFromBlocked: true } : {}),
    };
  });
  const ids = new Set(fromApi.map((item) => item.id));
  // Older messages loaded with "Load older messages" sit before this page: they stay.
  const oldestAt = fromApi.length > 0 ? Math.min(...fromApi.map(timeOf)) : -Infinity;
  const local = previous.filter(
    (item) =>
      !ids.has(item.id) &&
      (item.kind === 'system' ||
        (item.kind === 'text' &&
          (item.isPending === true || item.status === 'failed' || timeOf(item) < oldestAt))),
  );
  return sortByTime([...fromApi, ...local]);
}

/** An older page (from "Load older messages") added before what the thread shows. */
export function prependMessages(
  views: readonly MessageView[],
  previous: readonly ThreadItem[],
  partnerId: string,
): ThreadItem[] {
  const ids = new Set(previous.map((item) => item.id));
  const older = mapMessages(
    views.filter((view) => !ids.has(view.id)),
    [],
    partnerId,
  );
  return sortByTime([...older, ...previous]);
}

/** The oldest message the API sent for this thread: where an older page starts. */
export function oldestMessageId(items: readonly ThreadItem[]): string | null {
  const oldest = items.find(
    (item) => item.kind === 'text' && item.isPending !== true && item.status !== 'failed',
  );
  return oldest?.id ?? null;
}

const timeOf = (item: ThreadItem): number =>
  item.kind === 'date' || item.kind === 'resource' ? 0 : (item.at ?? 0);

function sortByTime(items: readonly ThreadItem[]): ThreadItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => timeOf(a.item) - timeOf(b.item) || a.index - b.index)
    .map((entry) => entry.item);
}

/** "Wednesday 25 Nov" and "Wed 25 Nov" (or "25/11"), or Today and Yesterday. */
function dayLabels(ms: number, now: number, words: DayWords) {
  const days = daysApart(ms, now);
  if (days === 0) return { label: words.today, shortLabel: words.today };
  if (days === 1) return { label: words.yesterday, shortLabel: words.yesterday };
  const date = new Date(ms);
  const numeric = numericDay(localDayParts(date), { withYear: false });
  if (numeric) return { label: numeric, shortLabel: numeric };
  const dayMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(date);
  const long = new Intl.DateTimeFormat(LOCALE, { weekday: 'long' }).format(date);
  const short = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' }).format(date);
  return { label: `${long} ${dayMonth}`, shortLabel: `${short} ${dayMonth}` };
}

/** A live thread as drawn: messages, notes and invitations by time, a divider per day. */
export function buildThread(
  items: readonly ThreadItem[],
  invites: readonly ThreadItem[],
  words: DayWords,
  now: number = Date.now(),
): ThreadItem[] {
  const sorted = sortByTime([...items.filter((item) => item.kind !== 'date'), ...invites]);
  const out: ThreadItem[] = [];
  let lastDay: number | null = null;
  for (const item of sorted) {
    const at = timeOf(item) || now;
    const day = startOfDay(at);
    if (day !== lastDay) {
      out.push({ kind: 'date', id: `day-${day}`, ...dayLabels(at, now, words) });
      lastDay = day;
    }
    out.push(item);
  }
  return out;
}

const INVITE_SHOWN: readonly ApiSession['status'][] = ['proposed', 'confirmed', 'declined'];

function inviteStatusOf(session: ApiSession): InviteStatus | null {
  if (session.status === 'confirmed') return 'confirmed';
  if (session.status === 'declined') return 'declined';
  if (session.status !== 'proposed') return null;
  return session.myRole === 'organiser' ? 'waiting' : 'pending';
}

/**
 * Session invitations between you and one partner, as thread items placed when they were
 * proposed. Sessions answers them; the thread only shows them.
 */
export function invitesWith(
  sessions: readonly ApiSession[],
  partnerId: string,
  options: { inCalendar: readonly string[]; partnerName: string },
): ThreadItem[] {
  const seen = new Set<string>();
  return sessions.flatMap((session) => {
    if (seen.has(session.id) || !INVITE_SHOWN.includes(session.status)) return [];
    if (session.participants.length !== 1 || session.participants[0]?.id !== partnerId) return [];
    const status = inviteStatusOf(session);
    if (!status) return [];
    seen.add(session.id);
    const start = Date.parse(session.startsAt);
    const end = Date.parse(session.endsAt);
    const day =
      numericDay(localDayParts(new Date(start)), { withYear: false }) ??
      new Intl.DateTimeFormat(LOCALE, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
        .format(start)
        .replace(',', '');
    const invite: Invite = {
      title: session.title,
      when: `${day} · ${clockOf(start)}–${clockOf(end)} your time · ${session.minutes} min`,
      short: `${day}, ${clockOf(start)}`,
      meta: `${session.exam.name} · with ${options.partnerName}`,
      status,
      ...(options.inCalendar.includes(session.id) ? { isInCalendar: true } : {}),
    };
    const at = Date.parse(session.createdAt);
    return [
      {
        kind: 'invite' as const,
        id: `invite-${session.id}`,
        from: session.myRole === 'organiser' ? ME : partnerId,
        invite,
        time: clockOf(at),
        at,
        sessionId: session.id,
      },
    ];
  });
}
