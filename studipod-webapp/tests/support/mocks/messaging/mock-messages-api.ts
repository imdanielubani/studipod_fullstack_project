import {
  groupInitials,
  MOCK_BLOCKED_BY_ME,
  MOCK_ME_ID,
  mockGroupsState,
  mockPerson,
  type StoredGroup,
} from '../groups/mock-groups-state';
import { mockModerationState } from '../moderation/mock-moderation-state';
import { ApiError, COMMON_ERROR_CODES } from '@/lib/api/api-error';

import { mentionsName } from '@/features/messaging/lib/mentions';

import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_TYPES,
  MESSAGE_DELETE_WINDOW_MS,
  MESSAGE_EDIT_WINDOW_MS,
  MESSAGE_MENTIONS_MAX,
  MESSAGE_REACTIONS,
  MESSAGE_TEXT_MAX,
  MESSAGES_ERROR_CODES,
  type Attachment,
  type MessagePolicy,
  type MessageReaction,
  type MessageSender,
  type ConversationView,
  type MessagesApi,
  type MessagesPerson,
  type MessageStatus,
  type MessageView,
  type StoryReplyResult,
  type StoryReplyView,
} from '@/features/messaging/api/contract';

/**
 * In-memory Messages API for development (tests only): a few partners and
 * conversations placed around the device's clock, answering the way studipod-backend does.
 * Your messages read as delivered after a second, and Sarah (online in the sample) reads
 * them after three. Tunde, who isn't a partner, has sent a message request. Study group chats
 * come from the mock Groups (join one and its chat appears; leave and it goes); messages there
 * from someone the candidate blocked carry `senderBlockedByYou`.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const DELIVERED_AFTER_MS = 1000;
const SEARCH_PAGE_SIZE = 20;
const SEEN_AFTER_MS = 3000;
const REQUESTS_PER_DAY = 10;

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

/** People who aren't partners: Tunde has sent you a message request. */
const OTHERS: readonly MessagesPerson[] = [
  person('tunde', 'Tunde Bakare', 'Medical doctor', 'Glasgow'),
];

/** A message request: who opened it, whether its one message is sent, and the answer. */
type StoredRequest = {
  fromMe: boolean;
  sentAt: number | null;
  accepted: boolean;
  declined: boolean;
};

/** A drawn study plan for the sample photo (no network needed). */
const SAMPLE_PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#eef2ff"/><rect x="40" y="40" width="560" height="56" rx="12" fill="#4f46e5"/><text x="64" y="77" font-family="Arial" font-size="24" fill="#fff">Physiology plan, week 3</text><g font-family="Arial" font-size="20" fill="#1e1b4b"><text x="64" y="150">Mon: Cardiovascular</text><text x="64" y="200">Wed: Respiratory</text><text x="64" y="250">Fri: Renal</text><text x="64" y="300">Sun: Mock viva</text></g></svg>',
)}`;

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
  attachment?: Attachment;
  /** Group chats: who sent it (your own carry your id). */
  senderId?: string;
  /** Group chats: members written as "@Full Name" in it, by id. */
  mentionIds?: string[];
  /** A reply to the partner's story: its preview as it was when you replied. */
  story?: StoryReplyView;
};

/** Like the API: a story's preview only while it hasn't run out. */
const storyNow = (story: StoryReplyView): StoryReplyView =>
  story.isAvailable && story.expiresAt && Date.parse(story.expiresAt) > Date.now()
    ? story
    : {
        id: story.id,
        isAvailable: false,
        kind: null,
        imageUrl: null,
        ownerId: null,
        expiresAt: null,
      };

type StoredConversation = {
  id: string;
  /** Empty for a group chat. */
  partnerId: string;
  /** A study group's chat: its group's id. */
  groupId?: string;
  partnerSince: number;
  messages: StoredMessage[];
  hiddenForMe: Set<string>;
  /** Partner messages up to this time are read. */
  readUpTo: number;
  isMarkedUnread: boolean;
  isMuted: boolean;
  isArchived: boolean;
  request?: StoredRequest;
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
  if (partnerId === 'rahul' && messages[1]) {
    messages.splice(1, 0, {
      id: 'rahul-photo',
      fromMe: true,
      text: 'My plan for the next few weeks',
      at: messages[1].at - MINUTE_MS,
      seenAt: messages[1].at - MINUTE_MS,
      attachment: {
        kind: 'image',
        name: 'Physiology plan.png',
        contentType: 'image/png',
        sizeBytes: 182_000,
        width: 640,
        height: 480,
        url: SAMPLE_PHOTO,
        downloadUrl: null,
        urlExpiresAt: null,
      },
    });
  }
  if (partnerId === 'chidi' && messages[2] && messages[1]) {
    messages[2].replyToId = messages[1].id;
    messages[2].reactions = { me: '❤️' };
  }
}

function fail(code: string, message: string, status: number, meta: Record<string, unknown> = {}) {
  return new ApiError({ status, code, message, meta });
}

/**
 * The test stories aren't known to the mock Messages: a reply names the partner's chat and
 * carries the story's preview. The real API takes only the story id and the text.
 */
export type SampleStoryReply = { partnerId: string; preview: StoryReplyView };

/** The mock's Messages API: the real contract, plus the test story a reply is about. */
export type MockMessagesApi = Omit<MessagesApi, 'replyToStory'> & {
  replyToStory(storyId: string, text: string, sample?: SampleStoryReply): Promise<StoryReplyResult>;
};

export function createMockMessagesApi(now: () => number = () => Date.now()): MockMessagesApi {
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

  const requestAt = now() - 3 * HOUR_MS;
  conversations.set('c-tunde', {
    id: 'c-tunde',
    partnerId: 'tunde',
    partnerSince: requestAt,
    messages: [
      {
        id: 'tunde-m1',
        fromMe: false,
        text: 'Hi Daniel, I saw you’re sitting the Final FRCA in September too. Would you like to revise together?',
        at: requestAt,
        seenAt: null,
      },
    ],
    hiddenForMe: new Set<string>(),
    readUpTo: 0,
    isMarkedUnread: false,
    isMuted: false,
    isArchived: false,
    request: { fromMe: false, sentAt: requestAt, accepted: false, declined: false },
  });

  let showOnline = true;
  let whoCanMessage: MessagePolicy = 'everyone';
  /** Off: nobody sees "Seen" on what they sent you, and you don't see theirs. */
  let readReceipts = true;
  /** People you opened a request with from their profile. */
  const met = new Map<string, MessagesPerson>();

  /** Partners, people in the sample, people you've met, or someone in one of your groups. */
  const personFor = (id: string): MessagesPerson | undefined => {
    const known = [...PARTNERS, ...OTHERS].find((entry) => entry.id === id) ?? met.get(id);
    if (known) return known;
    const inGroup = mockGroupsState().groups.some((group) =>
      group.members.some((member) => member.userId === id),
    );
    return inGroup && id !== MOCK_ME_ID
      ? person(id, mockPerson(id).fullName, 'Medical doctor', '')
      : undefined;
  };

  /** A request still waiting for an answer, either way. */
  const waiting = (conversation: StoredConversation) =>
    conversation.request && !conversation.request.accepted ? conversation.request : null;

  const partnerOf = (conversation: StoredConversation): MessagesPerson => {
    const found = personFor(conversation.partnerId);
    if (!found) throw fail(MESSAGES_ERROR_CODES.notFound, 'Conversation not found.', 404);
    const ago = LAST_SEEN_AGO[found.id];
    return {
      ...found,
      // Strangers don't see each other's online status while a request waits.
      presence:
        showOnline && !waiting(conversation)
          ? {
              isOnline: ONLINE.has(found.id),
              lastSeenAt: ago === undefined ? null : new Date(now() - ago).toISOString(),
            }
          : null,
    };
  };

  const statusOf = (conversation: StoredConversation, message: StoredMessage): MessageStatus => {
    // No ticks until a request is accepted, and none in group chats.
    if (waiting(conversation) || conversation.groupId) return 'sent';
    const age = now() - message.at;
    if (!readReceipts) return age >= DELIVERED_AFTER_MS ? 'delivered' : 'sent';
    if (message.seenAt !== null && message.seenAt <= now()) return 'seen';
    if (QUICK_READERS.has(conversation.partnerId) && age >= SEEN_AFTER_MS) return 'seen';
    return age >= DELIVERED_AFTER_MS ? 'delivered' : 'sent';
  };

  const restriction = () => {
    const until = mockModerationState.restrictionUntil();
    return until && Date.parse(until) > now() ? { until } : null;
  };

  /** The group behind a group chat, while the candidate is still in it (and it exists). */
  const groupOf = (conversation: StoredConversation): StoredGroup | null => {
    if (!conversation.groupId) return null;
    return mockGroupsState().groups.find((entry) => entry.id === conversation.groupId) ?? null;
  };
  const myRoleIn = (group: StoredGroup) =>
    group.members.find((member) => member.userId === MOCK_ME_ID)?.role ?? null;
  /** A group chat the candidate isn't (or is no longer) in. */
  const isOutside = (conversation: StoredConversation) =>
    conversation.groupId !== undefined &&
    (() => {
      const group = groupOf(conversation);
      return !group || myRoleIn(group) === null;
    })();

  /** Every group the candidate is in has its chat, seeded with the group's messages. */
  const syncGroupChats = () => {
    for (const group of mockGroupsState().groups) {
      if (conversations.has(group.conversationId) || myRoleIn(group) === null) continue;
      conversations.set(group.conversationId, {
        id: group.conversationId,
        partnerId: '',
        groupId: group.id,
        partnerSince: group.createdAt,
        messages: group.seedMessages.map((message) => ({
          id: message.id,
          fromMe: message.senderId === MOCK_ME_ID,
          text: message.text,
          at: message.at,
          seenAt: null,
          senderId: message.senderId,
          mentionIds: mentionsIn(
            group,
            message.text,
            group.members.map((member) => member.userId),
            message.senderId,
          ),
        })),
        hiddenForMe: new Set<string>(),
        // The newest message is unread in the FRCA group, so its chat shows a count.
        readUpTo:
          group.id === 'g-final-frca-sep-2027'
            ? (group.seedMessages.at(-2)?.at ?? 0)
            : (group.seedMessages.at(-1)?.at ?? 0),
        isMarkedUnread: false,
        isMuted: false,
        isArchived: false,
      });
    }
  };

  /**
   * Like the API: of the ids asked for, the group's members (never the sender) whose
   * "@Full Name" is in the text, at most 10.
   */
  const mentionsIn = (
    group: StoredGroup,
    text: string,
    ids: readonly string[],
    senderId: string,
  ): string[] =>
    [...new Set(ids)]
      .filter(
        (userId) =>
          userId !== senderId &&
          group.members.some((member) => member.userId === userId) &&
          mentionsName(text, mockPerson(userId).fullName),
      )
      .slice(0, MESSAGE_MENTIONS_MAX);

  const senderOf = (group: StoredGroup, userId: string): MessageSender => {
    return {
      ...mockPerson(userId),
      role: group.members.find((member) => member.userId === userId)?.role ?? null,
    };
  };

  const groupViewOf = (group: StoredGroup) => {
    const restricted = restriction();
    const reason = restricted
      ? ('restricted' as const)
      : group.status === 'suspended'
        ? ('groupSuspended' as const)
        : null;
    return {
      kind: 'group' as const,
      partner: null,
      group: {
        id: group.id,
        name: group.name,
        initials: groupInitials(group.name),
        memberCount: group.members.length,
        myRole: myRoleIn(group) ?? 'member',
        status: group.status === 'suspended' ? ('suspended' as const) : ('active' as const),
      },
      reason,
    };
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
    const request = waiting(conversation);
    const isPending = request !== null && (!request.fromMe || request.sentAt !== null);
    const group = groupOf(conversation);
    const asGroup = group ? groupViewOf(group) : null;
    const reason = asGroup
      ? asGroup.reason
      : restricted
        ? 'restricted'
        : isPending
          ? 'requestPending'
          : null;
    return {
      id: conversation.id,
      kind: asGroup ? 'group' : 'direct',
      partner: asGroup ? null : partnerOf(conversation),
      group: asGroup ? asGroup.group : null,
      lastMessage: last
        ? {
            id: last.id,
            text: lastDeleted ? null : last.text,
            at: new Date(last.at).toISOString(),
            fromMe: last.fromMe,
            status: last.fromMe ? statusOf(conversation, last) : null,
            isDeleted: lastDeleted,
            attachment:
              lastDeleted || !last.attachment
                ? null
                : { kind: last.attachment.kind, name: last.attachment.name },
            sender: group && last.senderId ? senderOf(group, last.senderId) : null,
            senderBlockedByYou: isFromBlocked(last),
            isStoryReply: !lastDeleted && last.story !== undefined,
          }
        : null,
      unreadCount,
      isMarkedUnread: conversation.isMarkedUnread,
      isMuted: conversation.isMuted,
      isArchived: conversation.isArchived,
      isNewPartner: !group && !conversation.request && conversation.messages.length === 0,
      canMessage: reason === null,
      cantMessageReason: reason,
      request: request ? { fromMe: request.fromMe } : null,
      updatedAt: new Date(last?.at ?? conversation.partnerSince).toISOString(),
    };
  };

  /** A group message from someone the candidate blocked. */
  const isFromBlocked = (message: StoredMessage) =>
    !message.fromMe && message.senderId !== undefined && MOCK_BLOCKED_BY_ME.has(message.senderId);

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
    const group = groupOf(conversation);
    const senderFor = (entry: StoredMessage) =>
      group && entry.senderId ? senderOf(group, entry.senderId) : null;
    return {
      id: message.id,
      fromMe: message.fromMe,
      sender: senderFor(message),
      text: isDeleted ? null : message.text,
      attachment: isDeleted ? null : (message.attachment ?? null),
      story: isDeleted || !message.story ? null : storyNow(message.story),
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
            sender: senderFor(quoted),
            text: quoted.deletedAt === undefined ? quoted.text : null,
            attachment:
              quoted.deletedAt === undefined && quoted.attachment
                ? { kind: quoted.attachment.kind, name: quoted.attachment.name }
                : null,
            isRemoved: false,
            isDeleted: quoted.deletedAt !== undefined,
          }
        : null,
      reactions: reactionsOf(message),
      mentions: isDeleted
        ? []
        : (message.mentionIds ?? []).map((userId) => ({
            userId,
            name: mockPerson(userId).fullName,
            isMe: userId === MOCK_ME_ID,
          })),
      senderBlockedByYou: isFromBlocked(message),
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
    syncGroupChats();
    const conversation = conversations.get(id);
    if (!conversation || isOutside(conversation))
      throw fail(MESSAGES_ERROR_CODES.notFound, 'Conversation not found.', 404);
    return conversation;
  };

  const isUnread = (view: ConversationView) => view.unreadCount > 0 || view.isMarkedUnread;
  const isReceived = (view: ConversationView) => view.request !== null && !view.request.fromMe;
  /** A request you deleted is gone for you. */
  const isGone = (conversation: StoredConversation) =>
    conversation.request?.fromMe === false && conversation.request.declined;
  const listed = () => {
    syncGroupChats();
    return [...conversations.values()]
      .filter((conversation) => !isGone(conversation) && !isOutside(conversation))
      .map(viewOf)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  };

  /** Group chats take messages from members while the group is active. */
  const checkGroup = (conversation: StoredConversation) => {
    const group = groupOf(conversation);
    if (group?.status === 'suspended') {
      throw fail(
        MESSAGES_ERROR_CODES.notAllowed,
        'This group is suspended. You can read it but not write in it.',
        403,
      );
    }
  };

  /** Refuses a message a request doesn't allow; true when this is its one message. */
  const checkRequest = (conversation: StoredConversation, hasFile: boolean): boolean => {
    const request = waiting(conversation);
    if (!request) return false;
    if (!request.fromMe) {
      throw fail(MESSAGES_ERROR_CODES.notAllowed, 'Accept the message request to reply.', 403);
    }
    if (request.sentAt !== null) {
      throw fail(
        MESSAGES_ERROR_CODES.notAllowed,
        'You can send more once they accept your message request.',
        403,
      );
    }
    if (hasFile) {
      throw fail(
        MESSAGES_ERROR_CODES.fileNotAllowed,
        'Files can be sent once they accept your message request.',
        403,
      );
    }
    return true;
  };

  const checkRequestLimit = () => {
    const since = now() - DAY_MS;
    const sent = [...conversations.values()].filter(
      (entry) => entry.request?.fromMe && (entry.request.sentAt ?? 0) > since,
    ).length;
    if (sent >= REQUESTS_PER_DAY) {
      throw fail(
        MESSAGES_ERROR_CODES.requestLimited,
        'You’ve sent 10 message requests today.',
        429,
        {
          retryAt: new Date(now() + DAY_MS).toISOString(),
          limit: REQUESTS_PER_DAY,
        },
      );
    }
  };

  const receivedRequest = (id: string) => {
    const conversation = find(id);
    const request = waiting(conversation);
    if (!request || request.fromMe || request.declined) {
      throw fail(MESSAGES_ERROR_CODES.noRequest, 'There’s no message request to answer here.', 409);
    }
    return request;
  };

  const findVisible = (id: string): StoredConversation => {
    const conversation = find(id);
    if (isGone(conversation)) {
      throw fail(MESSAGES_ERROR_CODES.notFound, 'Conversation not found.', 404);
    }
    return conversation;
  };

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

  const api: MockMessagesApi = {
    conversations: (filter = 'all') =>
      delay(() => {
        const views = listed();
        const inbox = views.filter((view) => !isReceived(view));
        const items =
          filter === 'requests'
            ? views.filter(isReceived)
            : filter === 'archived'
              ? inbox.filter((view) => view.isArchived)
              : filter === 'unread'
                ? inbox.filter(isUnread)
                : filter === 'groups'
                  ? inbox.filter((view) => view.kind === 'group' && !view.isArchived)
                  : inbox.filter((view) => !view.isArchived);
        return {
          items,
          unreadTotal: inbox.filter((view) => !view.isArchived && isUnread(view)).length,
          requestsCount: views.filter(isReceived).length,
          restriction: restriction(),
        };
      }),
    unread: () =>
      delay(
        () =>
          listed().filter((view) => !isReceived(view) && !view.isArchived && isUnread(view)).length,
      ),
    start: (partnerId) =>
      delay(() => {
        const found = [...conversations.values()].find((entry) => entry.partnerId === partnerId);
        if (found) {
          // Writing to someone whose request you deleted accepts it after all.
          if (found.request && isGone(found)) {
            found.request = { ...found.request, accepted: true, declined: false };
          }
          return viewOf(found);
        }
        const other = personFor(partnerId);
        if (!other)
          throw fail(MESSAGES_ERROR_CODES.notAllowed, 'You can’t message this person.', 403);
        checkRequestLimit();
        met.set(partnerId, other);
        const conversation: StoredConversation = {
          id: `c-${partnerId}`,
          partnerId,
          partnerSince: now(),
          messages: [],
          hiddenForMe: new Set<string>(),
          readUpTo: now(),
          isMarkedUnread: false,
          isMuted: false,
          isArchived: false,
          request: { fromMe: true, sentAt: null, accepted: false, declined: false },
        };
        conversations.set(conversation.id, conversation);
        return viewOf(conversation);
      }),
    accept: (id) =>
      delay(() => {
        const request = receivedRequest(id);
        request.accepted = true;
        return viewOf(find(id));
      }),
    decline: (id) =>
      delay(() => {
        receivedRequest(id).declined = true;
      }),
    conversation: (id) => delay(() => viewOf(findVisible(id))),
    messages: (id, options = {}) =>
      delay(() => {
        const conversation = findVisible(id);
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
          throw fail(COMMON_ERROR_CODES.validationFailed, 'Check the message.', 400);
        }
        checkGroup(conversation);
        const isRequest = checkRequest(conversation, false);
        if (isRequest) checkRequestLimit();
        if (options.replyToId) {
          const quoted = conversation.messages.find((entry) => entry.id === options.replyToId);
          if (!quoted || quoted.deletedAt !== undefined) {
            throw fail(
              COMMON_ERROR_CODES.validationFailed,
              'You can’t reply to this message.',
              400,
            );
          }
        }
        const message: StoredMessage = {
          id: newId('m'),
          fromMe: true,
          text: trimmed,
          at: now(),
          seenAt: null,
          ...(conversation.groupId ? { senderId: MOCK_ME_ID } : {}),
          ...(options.replyToId ? { replyToId: options.replyToId } : {}),
        };
        const group = groupOf(conversation);
        const mentionIds =
          group && options.mentions ? mentionsIn(group, trimmed, options.mentions, MOCK_ME_ID) : [];
        if (mentionIds.length > 0) message.mentionIds = mentionIds;
        conversation.messages.push(message);
        if (isRequest && conversation.request) conversation.request.sentAt = now();
        return messageView(conversation, message);
      }),
    replyToStory: async (storyId, text, sample) => {
      const preview = sample?.preview;
      if (!sample || !preview || preview.id !== storyId || !storyNow(preview).isAvailable) {
        throw fail(COMMON_ERROR_CODES.validationFailed, 'This story is no longer available.', 400);
      }
      const conversation = await api.start(sample.partnerId);
      const message = await api.send(conversation.id, text);
      const stored = find(conversation.id).messages.find((entry) => entry.id === message.id);
      if (stored) stored.story = preview;
      return {
        conversationId: conversation.id,
        message: { ...message, story: storyNow(preview) },
      };
    },
    sendFile: (id, file, options = {}) =>
      delay(() => {
        const conversation = findVisible(id);
        const caption = (options.text ?? '').trim();
        if (restriction()) {
          throw fail(MESSAGES_ERROR_CODES.restricted, 'You can’t send messages yet.', 403);
        }
        checkGroup(conversation);
        checkRequest(conversation, true);
        if (file.size > ATTACHMENT_MAX_BYTES) {
          throw fail(MESSAGES_ERROR_CODES.fileTooLarge, 'That file is too large.', 413, {
            maxBytes: ATTACHMENT_MAX_BYTES,
          });
        }
        if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type)) {
          throw fail(MESSAGES_ERROR_CODES.fileUnsupported, 'Send a photo or a PDF.', 415);
        }
        if (caption.length > MESSAGE_TEXT_MAX) {
          throw fail(COMMON_ERROR_CODES.validationFailed, 'Check the caption.', 400);
        }
        const kind = file.type === 'application/pdf' ? 'pdf' : 'image';
        const message: StoredMessage = {
          id: newId('m'),
          fromMe: true,
          text: caption,
          at: now(),
          seenAt: null,
          ...(conversation.groupId ? { senderId: MOCK_ME_ID } : {}),
          ...(options.replyToId ? { replyToId: options.replyToId } : {}),
          attachment: {
            kind,
            name: file.name || (kind === 'pdf' ? 'document.pdf' : 'photo.jpg'),
            contentType: file.type,
            sizeBytes: file.size,
            width: null,
            height: null,
            url: URL.createObjectURL(file),
            downloadUrl: null,
            urlExpiresAt: null,
          },
        };
        conversation.messages.push(message);
        return messageView(conversation, message);
      }),
    edit: (id, messageId, text) =>
      delay(() => {
        const conversation = find(id);
        const message = ownMessage(conversation, messageId, MESSAGE_EDIT_WINDOW_MS);
        if (message.text === '') {
          throw fail(
            MESSAGES_ERROR_CODES.notEditable,
            'Only a message’s words can be edited.',
            403,
          );
        }
        const trimmed = text.trim();
        if (!trimmed || trimmed.length > MESSAGE_TEXT_MAX) {
          throw fail(COMMON_ERROR_CODES.validationFailed, 'Check the message.', 400);
        }
        if (trimmed !== message.text) {
          message.text = trimmed;
          message.editedAt = now();
          // A mention stays only while its "@Full Name" is still written.
          message.mentionIds = (message.mentionIds ?? []).filter((userId) =>
            mentionsName(trimmed, mockPerson(userId).fullName),
          );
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
        syncGroupChats();
        const matches = [...conversations.values()]
          .filter((conversation) => !isGone(conversation) && !isOutside(conversation))
          .flatMap((conversation) =>
            conversation.messages
              .filter(
                (message) =>
                  !conversation.hiddenForMe.has(message.id) &&
                  message.deletedAt === undefined &&
                  (message.text.toLocaleLowerCase().includes(needle) ||
                    (message.attachment?.name.toLocaleLowerCase().includes(needle) ?? false)),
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
    presenceSettings: () => delay(() => ({ showOnline, readReceipts, whoCanMessage })),
    setPresenceSettings: (change) =>
      delay(() => {
        if (change.showOnline !== undefined) showOnline = change.showOnline;
        if (change.readReceipts !== undefined) readReceipts = change.readReceipts;
        if (change.whoCanMessage !== undefined) whoCanMessage = change.whoCanMessage;
        return { showOnline, readReceipts, whoCanMessage };
      }),
    report: (report) =>
      delay(() => {
        const conversation = find(report.conversationId);
        // In a group chat the report names its messages, all from one member.
        if (conversation.groupId && !report.messageIds?.length) {
          throw fail(COMMON_ERROR_CODES.validationFailed, 'Choose the messages to report.', 400);
        }
      }),
  };
  return api;
}
