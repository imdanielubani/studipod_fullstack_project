import { mockModerationState } from '@/features/moderation/api/mock-moderation-state';
import { ApiError } from '@/lib/api/api-error';

import {
  MESSAGE_DELETE_WINDOW_MS,
  MESSAGE_EDIT_WINDOW_MS,
  MESSAGE_REACTIONS,
  MESSAGE_TEXT_MAX,
  MESSAGES_ERROR_CODES,
  type MessageReaction,
  type ConversationView,
  type MessagesApi,
  type MessagesPerson,
  type MessageStatus,
  type MessageView,
} from './contract';

/**
 * In-memory Messages API for development (NEXT_PUBLIC_AUTH_MOCK=true): a few partners and
 * conversations placed around the device's clock, answering the way studipod-backend does.
 * Your messages read as delivered after a second, and Sarah (online in the sample) reads
 * them after three.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const DELIVERED_AFTER_MS = 1000;
const SEARCH_PAGE_SIZE = 20;
const SEEN_AFTER_MS = 3000;

const person = (id: string, fullName: string, profession: string, city: string): MessagesPerson => {
  const [firstName = fullName, lastName = ''] = fullName.split(' ');
  return {
    id,
    fullName,
    firstName,
    initials: `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase(),
    avatarUrl: null,
    profession,
    city,
    presence: null,
  };
};

/** Online now (the sample's Sarah and Chidi); everyone else was last seen this long ago. */
const ONLINE = new Set(['sarah', 'chidi']);
const LAST_SEEN_AGO: Readonly<Record<string, number>> = {
  rahul: 40 * MINUTE_MS,
  grace: 2 * HOUR_MS,
  ben: 3 * DAY_MS,
};

/** Same ids as the sample sessions, so session invitations land in the right thread. */
const PARTNERS: readonly MessagesPerson[] = [
  person('sarah', 'Sarah Kelly', 'Medical doctor', 'Manchester'),
  person('rahul', 'Rahul Patel', 'Medical doctor', 'London'),
  person('chidi', 'Chidi Okafor', 'Medical doctor', 'Leeds'),
  person('grace', 'Grace Eze', 'Medical doctor', 'Nottingham'),
  person('ben', 'Ben Turner', 'Medical doctor', 'Bristol'),
];

/** Reads your messages quickly (the sample shows her online). */
const QUICK_READERS = new Set(['sarah']);

type StoredMessage = {
  id: string;
  fromMe: boolean;
  text: string;
  at: number;
  /** When the partner read it (your messages only). */
  seenAt: number | null;
  editedAt?: number;
  /** Deleted for everyone by its sender. */
  deletedAt?: number;
  replyToId?: string;
  /** Reactions by "me" and by the partner. */
  reactions?: Partial<Record<'me' | 'partner', MessageReaction>>;
};

type StoredConversation = {
  id: string;
  partnerId: string;
  partnerSince: number;
  messages: StoredMessage[];
  hiddenForMe: Set<string>;
  /** Partner messages up to this time are read. */
  readUpTo: number;
  isMarkedUnread: boolean;
  isMuted: boolean;
  isArchived: boolean;
};

type Seed = { partnerId: string; daysAgo: number; lines: [boolean, string, number][] };

/** [fromMe, text, minutes before now] */
const SEEDS: readonly Seed[] = [
  {
    partnerId: 'sarah',
    daysAgo: 30,
    lines: [
      [false, 'Hi Daniel! Are you free to practise Pharmacology this week?', 2 * 24 * 60],
      [true, 'Yes, Thursday evening works for me.', 2 * 24 * 60 - 6],
      [false, 'Perfect. I’ll send an invite for 19:00.', 2 * 24 * 60 - 8],
      [false, 'See you at 19:00!', 27],
    ],
  },
  {
    partnerId: 'rahul',
    daysAgo: 20,
    lines: [
      [true, 'Thanks for the session yesterday, it really helped.', 26 * 60],
      [false, 'Same here. Shall we do Physiology next?', 25 * 60],
    ],
  },
  {
    partnerId: 'chidi',
    daysAgo: 12,
    lines: [
      [false, 'Do you have notes on the ICM viva?', 3 * 24 * 60],
      [true, 'I’ll share them after the weekend.', 3 * 24 * 60 - 20],
      [false, 'Great, thank you!', 40],
      [false, 'Also free on Sunday morning if you are.', 38],
    ],
  },
  { partnerId: 'grace', daysAgo: 1, lines: [] },
  {
    partnerId: 'ben',
    daysAgo: 9,
    lines: [
      [false, 'Good luck with ICM!', 5 * 24 * 60],
      [false, 'Can you share your RCoA login so I can see the question bank?', 5 * 24 * 60 - 2],
    ],
  },
];

/** A reply and reactions in the sample conversations, to show what they look like. */
function decorate(partnerId: string, messages: StoredMessage[]): void {
  if (partnerId === 'sarah' && messages[1]) messages[1].reactions = { partner: '👍' };
  if (partnerId === 'chidi' && messages[2] && messages[1]) {
    messages[2].replyToId = messages[1].id;
    messages[2].reactions = { me: '❤️' };
  }
}

function fail(code: string, message: string, status: number, meta: Record<string, unknown> = {}) {
  return new ApiError({ status, code, message, meta });
}

export function createMockMessagesApi(now: () => number = () => Date.now()): MessagesApi {
  let next = 0;
  const newId = (prefix: string) => `${prefix}-${now().toString(36)}-${(next += 1)}`;

  const conversations = new Map<string, StoredConversation>(
    SEEDS.map((seed) => {
      const messages = seed.lines.map(([fromMe, text, minutesAgo], index) => {
        const at = now() - minutesAgo * MINUTE_MS;
        return {
          id: `${seed.partnerId}-m${index + 1}`,
          fromMe,
          text,
          at,
          seenAt: fromMe ? at : null,
        };
      });
      decorate(seed.partnerId, messages);
      const lastFromMe = [...messages].reverse().find((message) => message.fromMe);
      const readUpTo =
        seed.partnerId === 'chidi' ? (lastFromMe?.at ?? 0) : (messages.at(-1)?.at ?? 0);
      return [
        `c-${seed.partnerId}`,
        {
          id: `c-${seed.partnerId}`,
          partnerId: seed.partnerId,
          partnerSince: now() - seed.daysAgo * DAY_MS,
          messages,
          hiddenForMe: new Set<string>(),
          readUpTo,
          isMarkedUnread: false,
          isMuted: false,
          isArchived: false,
        },
      ];
    }),
  );

  let showOnline = true;

  const partnerOf = (conversation: StoredConversation): MessagesPerson => {
    const found = PARTNERS.find((entry) => entry.id === conversation.partnerId);
    if (!found) throw fail(MESSAGES_ERROR_CODES.notFound, 'Conversation not found.', 404);
    const ago = LAST_SEEN_AGO[found.id];
    return {
      ...found,
      presence: showOnline
        ? {
            isOnline: ONLINE.has(found.id),
            lastSeenAt: ago === undefined ? null : new Date(now() - ago).toISOString(),
          }
        : null,
    };
  };

  const statusOf = (conversation: StoredConversation, message: StoredMessage): MessageStatus => {
    const age = now() - message.at;
    if (message.seenAt !== null && message.seenAt <= now()) return 'seen';
    if (QUICK_READERS.has(conversation.partnerId) && age >= SEEN_AFTER_MS) return 'seen';
    return age >= DELIVERED_AFTER_MS ? 'delivered' : 'sent';
  };

  const restriction = () => {
    const until = mockModerationState.restrictionUntil();
    return until && Date.parse(until) > now() ? { until } : null;
  };

  const viewOf = (conversation: StoredConversation): ConversationView => {
    const visible = conversation.messages.filter(
      (message) => !conversation.hiddenForMe.has(message.id),
    );
    const last = visible.at(-1) ?? null;
    const lastDeleted = last?.deletedAt !== undefined;
    const unreadCount = conversation.messages.filter(
      (message) => !message.fromMe && message.at > conversation.readUpTo,
    ).length;
    const restricted = restriction();
    return {
      id: conversation.id,
      partner: partnerOf(conversation),
      lastMessage: last
        ? {
            id: last.id,
            text: lastDeleted ? null : last.text,
            at: new Date(last.at).toISOString(),
            fromMe: last.fromMe,
            status: last.fromMe ? statusOf(conversation, last) : null,
            isDeleted: lastDeleted,
          }
        : null,
      unreadCount,
      isMarkedUnread: conversation.isMarkedUnread,
      isMuted: conversation.isMuted,
      isArchived: conversation.isArchived,
      isNewPartner: conversation.messages.length === 0,
      canMessage: !restricted,
      cantMessageReason: restricted ? 'restricted' : null,
      updatedAt: new Date(last?.at ?? conversation.partnerSince).toISOString(),
    };
  };

  const reactionsOf = (message: StoredMessage) => {
    if (message.deletedAt !== undefined) return [];
    const chosen = message.reactions ?? {};
    return MESSAGE_REACTIONS.flatMap((emoji) => {
      const count = (chosen.me === emoji ? 1 : 0) + (chosen.partner === emoji ? 1 : 0);
      return count > 0 ? [{ emoji, count, isMine: chosen.me === emoji }] : [];
    });
  };

  const messageView = (conversation: StoredConversation, message: StoredMessage): MessageView => {
    const isDeleted = message.deletedAt !== undefined;
    const quoted = message.replyToId
      ? conversation.messages.find((entry) => entry.id === message.replyToId)
      : undefined;
    return {
      id: message.id,
      fromMe: message.fromMe,
      text: isDeleted ? null : message.text,
      at: new Date(message.at).toISOString(),
      status: message.fromMe ? statusOf(conversation, message) : null,
      isRemoved: false,
      isDeleted,
      editedAt:
        isDeleted || message.editedAt === undefined
          ? null
          : new Date(message.editedAt).toISOString(),
      replyTo: quoted
        ? {
            id: quoted.id,
            fromMe: quoted.fromMe,
            text: quoted.deletedAt === undefined ? quoted.text : null,
            isRemoved: false,
            isDeleted: quoted.deletedAt !== undefined,
          }
        : null,
      reactions: reactionsOf(message),
    };
  };

  /** One of your messages you may still change: within `windowMs` and not deleted. */
  const ownMessage = (conversation: StoredConversation, messageId: string, windowMs: number) => {
    const message = conversation.messages.find((entry) => entry.id === messageId);
    if (!message) throw fail(MESSAGES_ERROR_CODES.notFound, 'Message not found.', 404);
    if (!message.fromMe || message.deletedAt !== undefined || now() - message.at > windowMs) {
      throw fail(MESSAGES_ERROR_CODES.notEditable, 'This message can’t be changed.', 403);
    }
    return message;
  };

  const messageIn = (conversation: StoredConversation, messageId: string) => {
    const message = conversation.messages.find((entry) => entry.id === messageId);
    if (!message) throw fail(MESSAGES_ERROR_CODES.notFound, 'Message not found.', 404);
    return message;
  };

  const find = (id: string): StoredConversation => {
    const conversation = conversations.get(id);
    if (!conversation) throw fail(MESSAGES_ERROR_CODES.notFound, 'Conversation not found.', 404);
    return conversation;
  };

  const isUnread = (view: ConversationView) => view.unreadCount > 0 || view.isMarkedUnread;

  const delay = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(structuredClone(value()));
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }, 150);
    });

  return {
    conversations: (filter = 'all') =>
      delay(() => {
        const views = [...conversations.values()]
          .map(viewOf)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const items =
          filter === 'archived'
            ? views.filter((view) => view.isArchived)
            : filter === 'unread'
              ? views.filter(isUnread)
              : views.filter((view) => !view.isArchived);
        return {
          items,
          unreadTotal: views.filter((view) => !view.isArchived && isUnread(view)).length,
          restriction: restriction(),
        };
      }),
    unread: () =>
      delay(
        () =>
          [...conversations.values()]
            .map(viewOf)
            .filter((view) => !view.isArchived && isUnread(view)).length,
      ),
    start: (partnerId) =>
      delay(() => {
        const found = [...conversations.values()].find((entry) => entry.partnerId === partnerId);
        if (!found) throw fail(MESSAGES_ERROR_CODES.notAllowed, 'Not a partner.', 403);
        return viewOf(found);
      }),
    conversation: (id) => delay(() => viewOf(find(id))),
    messages: (id, options = {}) =>
      delay(() => {
        const conversation = find(id);
        const visible = conversation.messages.filter(
          (message) => !conversation.hiddenForMe.has(message.id),
        );
        const end = options.before
          ? visible.findIndex((message) => message.id === options.before)
          : visible.length;
        const limit = options.limit ?? 50;
        const stop = end < 0 ? visible.length : end;
        const start = Math.max(0, stop - limit);
        return {
          items: visible.slice(start, stop).map((message) => messageView(conversation, message)),
          hasMore: start > 0,
        };
      }),
    send: (id, text, options = {}) =>
      delay(() => {
        const conversation = find(id);
        const trimmed = text.trim();
        const restricted = restriction();
        if (restricted) {
          throw fail(MESSAGES_ERROR_CODES.restricted, 'You can’t send messages yet.', 403, {
            until: restricted.until,
          });
        }
        if (!trimmed || trimmed.length > MESSAGE_TEXT_MAX) {
          throw fail('common.validation_failed', 'Check the message.', 400);
        }
        if (options.replyToId) {
          const quoted = conversation.messages.find((entry) => entry.id === options.replyToId);
          if (!quoted || quoted.deletedAt !== undefined) {
            throw fail('common.validation_failed', 'You can’t reply to this message.', 400);
          }
        }
        const message: StoredMessage = {
          id: newId('m'),
          fromMe: true,
          text: trimmed,
          at: now(),
          seenAt: null,
          ...(options.replyToId ? { replyToId: options.replyToId } : {}),
        };
        conversation.messages.push(message);
        return messageView(conversation, message);
      }),
    edit: (id, messageId, text) =>
      delay(() => {
        const conversation = find(id);
        const message = ownMessage(conversation, messageId, MESSAGE_EDIT_WINDOW_MS);
        const trimmed = text.trim();
        if (!trimmed || trimmed.length > MESSAGE_TEXT_MAX) {
          throw fail('common.validation_failed', 'Check the message.', 400);
        }
        if (trimmed !== message.text) {
          message.text = trimmed;
          message.editedAt = now();
        }
        return messageView(conversation, message);
      }),
    deleteForEveryone: (id, messageId) =>
      delay(() => {
        const conversation = find(id);
        const found = messageIn(conversation, messageId);
        if (found.fromMe && found.deletedAt !== undefined) return;
        const message = ownMessage(conversation, messageId, MESSAGE_DELETE_WINDOW_MS);
        message.deletedAt = now();
        delete message.reactions;
      }),
    react: (id, messageId, emoji) =>
      delay(() => {
        const conversation = find(id);
        const message = messageIn(conversation, messageId);
        if (message.deletedAt !== undefined) {
          throw fail(MESSAGES_ERROR_CODES.notEditable, 'You can’t react to this message.', 403);
        }
        message.reactions = { ...message.reactions, me: emoji };
        return messageView(conversation, message);
      }),
    unreact: (id, messageId) =>
      delay(() => {
        const message = messageIn(find(id), messageId);
        if (message.reactions) delete message.reactions.me;
      }),
    read: (id) =>
      delay(() => {
        const conversation = find(id);
        conversation.readUpTo = now();
        conversation.isMarkedUnread = false;
      }),
    update: (id, change) =>
      delay(() => {
        const conversation = find(id);
        if (change.isMuted !== undefined) conversation.isMuted = change.isMuted;
        if (change.isArchived !== undefined) conversation.isArchived = change.isArchived;
        if (change.isMarkedUnread !== undefined) {
          conversation.isMarkedUnread = change.isMarkedUnread;
        }
        return viewOf(conversation);
      }),
    deleteForMe: (id, messageId) =>
      delay(() => {
        find(id).hiddenForMe.add(messageId);
      }),
    restore: (id, messageId) =>
      delay(() => {
        find(id).hiddenForMe.delete(messageId);
      }),
    search: (query, options = {}) =>
      delay(() => {
        const needle = query.trim().toLocaleLowerCase();
        const matches = [...conversations.values()]
          .flatMap((conversation) =>
            conversation.messages
              .filter(
                (message) =>
                  !conversation.hiddenForMe.has(message.id) &&
                  message.deletedAt === undefined &&
                  message.text.toLocaleLowerCase().includes(needle),
              )
              .map((message) => ({
                conversationId: conversation.id,
                message: messageView(conversation, message),
              })),
          )
          .sort((a, b) => b.message.at.localeCompare(a.message.at));
        const start = options.before
          ? matches.findIndex((match) => match.message.id === options.before) + 1
          : 0;
        const page = matches.slice(start, start + SEARCH_PAGE_SIZE);
        return { items: page, hasMore: matches.length > start + SEARCH_PAGE_SIZE };
      }),
    presenceSettings: () => delay(() => ({ showOnline })),
    setPresenceSettings: (next) =>
      delay(() => {
        showOnline = next;
        return { showOnline };
      }),
    report: (report) =>
      delay(() => {
        find(report.conversationId);
      }),
  };
}
