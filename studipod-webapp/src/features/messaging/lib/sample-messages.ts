import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { lastSeenOf, type PresenceWords } from '@/lib/presence/presence-status';
import { formatClockMinutes } from '@/lib/utilities/clock';

import type {
  Attachment,
  CantMessageReason,
  FileSummary,
  GroupMemberRole,
  MessageMention,
  MessageRequest,
  SharedPostView,
  SharedProfileView,
  StoryReplyView,
} from '../api/contract';

/** Design states reachable with `?preview=` (UI only, on sample data). */
export const MESSAGES_PREVIEWS = [
  'default',
  'invite',
  'loading',
  'error',
  'empty',
  'failed',
  'sharedPost',
  'newChat',
] as const;
export type MessagesPreview = (typeof MESSAGES_PREVIEWS)[number];

export const CONVERSATION_FILTERS = ['all', 'unread', 'groups', 'archived'] as const;
export type ConversationFilter = (typeof CONVERSATION_FILTERS)[number];

/** Longest message the composer takes; longer notes belong in a shared resource. */
export const MESSAGE_MAX = 2000;
export const REPORT_DETAILS_MAX = 500;

/** Fake reference for the "couldn’t load" state; support asks for it. */
export const SAMPLE_ERROR_REFERENCE = '2MK7-15';

/** A person's id: the sample's names ("sarah"), or user ids from the API. */
export type PersonId = string;
/** The signed-in candidate. */
export const ME = 'me';
export type Sender = PersonId | typeof ME;

export type Person = {
  id: PersonId;
  name: string;
  firstName: string;
  initials: string;
  tone: AvatarTone;
  /** Their profile photo (API people); the initials show without one. */
  photoUrl?: string | null;
  profession: string;
  city: string;
  isOnline: boolean;
  /** "yesterday", "2h ago": shown as "Last seen …" when offline; empty when not known. */
  lastSeen: string;
  /**
   * When they were last seen (API people), so the words refresh as time passes; the sample's
   * people have only `lastSeen`. Null or missing: `lastSeen` is used.
   */
  lastSeenMs?: number | null;
  /**
   * Whether their online status is shared with you (neither of you hides it). Offline and
   * never seen still shows "Offline"; not shared shows nothing, not even "Offline".
   */
  hasPresence: boolean;
  /** Profile shown by View profile (sample-profiles.ts in sample mode, the API when live). */
  profileId: string;
};

export const PEOPLE: Readonly<Record<string, Person>> = {
  sarah: {
    id: 'sarah',
    name: 'Sarah Kelly',
    firstName: 'Sarah',
    initials: 'SK',
    tone: 'rose',
    profession: 'Medical doctor',
    city: 'Manchester',
    isOnline: true,
    lastSeen: 'today',
    hasPresence: true,
    profileId: 'sarah',
  },
  chidi: {
    id: 'chidi',
    name: 'Chidi Okafor',
    firstName: 'Chidi',
    initials: 'CO',
    tone: 'green',
    profession: 'Medical doctor',
    city: 'Leeds',
    isOnline: true,
    lastSeen: 'today',
    hasPresence: true,
    profileId: 'chidi',
  },
  rahul: {
    id: 'rahul',
    name: 'Rahul Patel',
    firstName: 'Rahul',
    initials: 'RP',
    tone: 'blue',
    profession: 'Medical doctor',
    city: 'Edinburgh',
    isOnline: false,
    lastSeen: 'yesterday',
    hasPresence: true,
    profileId: 'rahul',
  },
  ben: {
    id: 'ben',
    name: 'Ben Turner',
    firstName: 'Ben',
    initials: 'BT',
    tone: 'amber',
    profession: 'Medical doctor',
    city: 'London',
    isOnline: false,
    lastSeen: 'yesterday',
    hasPresence: true,
    profileId: 'ben',
  },
  grace: {
    id: 'grace',
    name: 'Grace Eze',
    firstName: 'Grace',
    initials: 'GE',
    tone: 'rose',
    profession: 'Medical doctor',
    city: 'Nottingham',
    isOnline: false,
    lastSeen: '2h ago',
    hasPresence: true,
    profileId: 'grace',
  },
  mei: {
    id: 'mei',
    name: 'Mei Chen',
    firstName: 'Mei',
    initials: 'MC',
    tone: 'rose',
    profession: 'Medical doctor',
    city: 'London',
    isOnline: false,
    lastSeen: 'today',
    hasPresence: true,
    profileId: 'mei',
  },
  olivia: {
    id: 'olivia',
    name: 'Olivia Grant',
    firstName: 'Olivia',
    initials: 'OG',
    tone: 'green',
    profession: 'Medical doctor',
    city: 'York',
    isOnline: false,
    lastSeen: 'yesterday',
    hasPresence: true,
    profileId: 'olivia',
  },
  james: {
    id: 'james',
    name: 'James Mitchell',
    firstName: 'James',
    initials: 'JM',
    tone: 'blue',
    profession: 'Medical doctor',
    city: 'Newcastle',
    isOnline: false,
    lastSeen: 'today',
    hasPresence: true,
    profileId: 'james',
  },
};

const registered = new Map<string, Person>();

/** People from the API (Messages and its sync register them as conversations load). */
export function registerMessagePeople(people: readonly Person[]): void {
  for (const entry of people) registered.set(entry.id, entry);
}

/** Whether the API has told Messages about this person already. */
export function isKnownPerson(id: PersonId): boolean {
  return registered.has(id);
}

/** A person from the API or the sample. Unknown ids get an empty name rather than a crash. */
export function personOf(id: PersonId): Person {
  return (
    registered.get(id) ??
    PEOPLE[id] ?? {
      id,
      name: '',
      firstName: '',
      initials: '',
      tone: 'blue',
      profession: '',
      city: '',
      isOnline: false,
      lastSeen: '',
      hasPresence: false,
      profileId: id,
    }
  );
}

/** Connected partners, in the order New message lists them (the newest first). */
export const PARTNER_IDS: readonly PersonId[] = ['grace', 'chidi', 'sarah', 'rahul', 'ben'];

export type DeliveryStatus = 'sent' | 'delivered' | 'seen' | 'failed';

/**
 * `pending`: waiting for the candidate to answer. `waiting`: the candidate sent it and the
 * partner hasn't answered yet.
 */
export type InviteStatus = 'confirmed' | 'pending' | 'waiting' | 'declined';

export type Invite = {
  title: string;
  /** "Thu 26 Nov · 7:00 PM–8:00 PM your time · 60 min" */
  when: string;
  /** "Thu 26 Nov, 7:00 PM": the list preview and the confirmation toast. */
  short: string;
  /** "Final FRCA · with Sarah Kelly" */
  meta: string;
  status: InviteStatus;
  /** Already in the candidate's calendar: only View session is offered. */
  isInCalendar?: boolean;
};

/** The message a reply quotes (its text is null when removed or deleted for everyone). */
export type QuotedItem = {
  id: string;
  from: Sender;
  text: string | null;
  /** The file it carried. */
  attachment?: FileSummary;
  isRemoved?: boolean;
  isDeleted?: boolean;
};

/** A Feed post shared in a message (its card opens the post). */
/** A Feed post sent to a chat; live chats carry the card as the API drew it for you. */
export type SharedPostRef = { postId: string; card?: SharedPostView };

/** One emoji on a message: how many chose it, and whether you did. */
export type Reaction = { emoji: string; count: number; isMine: boolean };

export type ThreadItem =
  | { kind: 'date'; id: string; label: string; shortLabel: string }
  | {
      kind: 'text';
      id: string;
      from: Sender;
      text: string;
      time: string;
      status?: DeliveryStatus;
      /** Group role shown after the name ("Moderator"); members show none. */
      role?: GroupMemberRole;
      /** Live: when it was sent (ms), to place it among the days. */
      at?: number;
      /** Removed by StudiPod: the text is gone and a note shows instead. */
      isRemoved?: boolean;
      /** Deleted for everyone by the sender: the text is gone and a note shows instead. */
      isDeleted?: boolean;
      /** The sender changed the text after sending it. */
      isEdited?: boolean;
      /** The message this one replies to. */
      replyTo?: QuotedItem;
      reactions?: readonly Reaction[];
      /** Group chats: people it names as "@Full Name", highlighted in the bubble. */
      mentions?: readonly MessageMention[];
      /**
       * Live: its photo or PDF. While it uploads, `url` is a preview made on this device;
       * `file` is kept so a failed upload can be sent again.
       */
      attachment?: Attachment;
      file?: File;
      /** Live: written here and not yet confirmed by the API. */
      isPending?: boolean;
      /** Group chats: you blocked the sender, so it shows collapsed until you choose Show. */
      isFromBlocked?: boolean;
      /** Sample: a Feed post shared with the message, shown as a card above the words. */
      sharedPost?: SharedPostRef;
      /** Live: someone's profile shared with the message, shown as a card above the words. */
      sharedProfile?: SharedProfileView;
      /** A reply to a partner's story: its preview shows above the words. */
      story?: StoryReplyView;
    }
  | {
      kind: 'invite';
      id: string;
      from: Sender;
      invite: Invite;
      time: string;
      /** Live: when it was proposed (ms). */
      at?: number;
      /** Live: the session it stands for (Sessions answers it). */
      sessionId?: string;
    }
  | {
      kind: 'resource';
      id: string;
      from: Sender;
      title: string;
      detail: string;
      time: string;
      role?: GroupMemberRole;
    }
  | {
      kind: 'system';
      id: string;
      text: string;
      tone: 'success' | 'neutral';
      /** Live: when it was added (ms). */
      at?: number;
    };

export type MessageItem = Extract<ThreadItem, { kind: 'text' | 'invite' | 'resource' }>;

export type GroupDetails = {
  name: string;
  initials: string;
  tone: AvatarTone;
  /** Everyone but the candidate, moderator first. */
  memberIds: readonly PersonId[];
  moderatorId: PersonId;
  about: string;
  createdBy: PersonId;
  /** Live: the group's id; its page is /groups/<id>. */
  groupId?: string;
  /** Live: everyone in it, you included (the list knows it before the members load). */
  memberCount?: number;
  /** Live: your role in it. */
  myRole?: GroupMemberRole;
  /** Live: everyone's role but yours, once the group's members have loaded. */
  roles?: Readonly<Record<PersonId, GroupMemberRole>>;
  /** Live: suspended by StudiPod; members can read but not write. */
  isSuspended?: boolean;
};

/** How many people are in a group, you included. */
export function memberCountOf(group: GroupDetails): number {
  return group.memberCount ?? group.memberIds.length + 1;
}

export type Conversation = {
  id: string;
  kind: 'direct' | 'group';
  /** The other person, for a one-to-one conversation. */
  personId?: PersonId;
  group?: GroupDetails;
  items: readonly ThreadItem[];
  /** Sort key: the newest conversation is first. */
  updatedAt: number;
  /** "4:33 PM", "Yesterday", "Fri", "4 Nov". */
  timeLabel: string;
  unread: number;
  /** A new partner nobody has written to yet ("New partner — say hello"). */
  isNewPartner: boolean;
  /** Opened at least once: a new partner no longer counts as unread. */
  hasOpened: boolean;
  isMarkedUnread: boolean;
  isArchived: boolean;
  isMuted: boolean;
  isBlocked: boolean;
  /** Someone typing right now. */
  typing?: PersonId;
  /** Phones: the line under the top bar ("Pharmacology practice today at 7:00 PM"). */
  statusNote?: string;
  /** Suggested first messages for a new partner. */
  starters?: readonly string[];
  /** What the new partner is preparing for (the empty thread's note). */
  starterNote?: string;
  /** Live: the list's last message (the thread may not be loaded yet). */
  summary?: {
    text: string | null;
    fromMe: boolean;
    isDeleted?: boolean;
    attachment?: FileSummary;
    /** Group chats: who sent it ("Chidi: …"). */
    senderFirstName?: string;
    /** Group chats: you blocked who sent it, so the preview doesn't show it. */
    isFromBlocked?: boolean;
    /** It carries a Feed post ("Shared a post" without a note). */
    isSharedPost?: boolean;
    /** It carries someone's profile ("Shared a profile" without a note). */
    isSharedProfile?: boolean;
    /** It replies to a story ("Replied to your story: …" / "You replied to their story"). */
    isStoryReply?: boolean;
  } | null;
  /** Live: why new messages can't be sent; null when they can. */
  cantMessage?: CantMessageReason | null;
  /** Live: a message request waiting for an answer (`fromMe`: you sent it). */
  request?: MessageRequest | null;
  /** Live: the messages have been loaded at least once. */
  isLoaded?: boolean;
  /** Live: older messages than the thread shows can be loaded. */
  hasOlder?: boolean;
  /**
   * Sample: a chat just started from the Feed with someone who isn't a new partner, so the
   * empty thread says where the conversation starts instead of offering first messages.
   */
  isFreshChat?: boolean;
};

const TODAY = { kind: 'date', label: 'Today', shortLabel: 'Today' } as const;

const SARAH: Conversation = {
  id: 'sarah',
  kind: 'direct',
  personId: 'sarah',
  updatedAt: 1633,
  timeLabel: '16:33',
  unread: 0,
  isNewPartner: false,
  hasOpened: true,
  isMarkedUnread: false,
  isArchived: false,
  isMuted: false,
  isBlocked: false,
  typing: 'sarah',
  statusNote: 'Pharmacology practice today at 7:00 PM',
  items: [
    { kind: 'date', id: 's-d1', label: 'Wednesday 25 Nov', shortLabel: 'Wed 25 Nov' },
    {
      kind: 'text',
      id: 's-1',
      from: 'sarah',
      text: 'Hi Daniel! Are you free to practise Pharmacology this week?',
      time: '20:14',
    },
    {
      kind: 'text',
      id: 's-2',
      from: ME,
      text: 'Yes, Thursday evening works for me.',
      time: '20:20',
      status: 'seen',
    },
    {
      kind: 'invite',
      id: 's-3',
      from: 'sarah',
      time: '20:22',
      invite: {
        title: 'Pharmacology practice',
        when: 'Thu 26 Nov · 7:00 PM–8:00 PM your time · 60 min',
        short: 'Thu 26 Nov, 7:00 PM',
        meta: 'Final FRCA · with Sarah Kelly',
        status: 'confirmed',
      },
    },
    {
      kind: 'system',
      id: 's-4',
      text: 'You accepted this session · Wed 8:25 PM',
      tone: 'success',
    },
    { ...TODAY, id: 's-d2' },
    {
      kind: 'text',
      id: 's-5',
      from: ME,
      text: 'Perfect, I’ll bring anticoagulant questions.',
      time: '16:31',
      status: 'seen',
    },
    { kind: 'text', id: 's-6', from: 'sarah', text: 'See you at 19:00!', time: '16:33' },
  ],
};

const GROUP: Conversation = {
  id: 'final-frca-sep-2027',
  kind: 'group',
  updatedAt: 1540,
  timeLabel: '15:40',
  unread: 2,
  isNewPartner: false,
  hasOpened: true,
  isMarkedUnread: false,
  isArchived: false,
  isMuted: false,
  isBlocked: false,
  group: {
    name: 'Final FRCA, Sep 2027',
    initials: 'FG',
    tone: 'amber',
    memberIds: ['chidi', 'sarah', 'rahul', 'mei', 'james', 'olivia'],
    moderatorId: 'chidi',
    about:
      'Candidates sitting the Final FRCA in September 2027. Weekly mocks, shared notes and moral support.',
    createdBy: 'chidi',
  },
  items: [
    { kind: 'date', id: 'g-d1', label: 'Yesterday', shortLabel: 'Yesterday' },
    {
      kind: 'text',
      id: 'g-1',
      from: 'mei',
      text: 'Has anyone found a good way to revise the physics of ultrasound?',
      time: '21:10',
    },
    {
      kind: 'text',
      id: 'g-2',
      from: 'james',
      text: 'I’m running a mock exam on Sunday at 14:00 if anyone’s free.',
      time: '21:20',
    },
    {
      kind: 'text',
      id: 'g-blocked',
      from: 'olivia',
      text: 'Message me privately for paid answers to this year’s papers.',
      time: '21:22',
      isFromBlocked: true,
    },
    {
      kind: 'text',
      id: 'g-3',
      from: ME,
      text: 'Count me in for Sunday.',
      time: '21:24',
      status: 'delivered',
    },
    { ...TODAY, id: 'g-d2' },
    {
      kind: 'text',
      id: 'g-4',
      from: 'mei',
      text: 'I’m in for James’s mock on Sunday too!',
      time: '15:20',
    },
    {
      kind: 'resource',
      id: 'g-5',
      from: 'chidi',
      role: 'moderator',
      title: 'Shared revision notes',
      detail: 'Physics & clinical measurement · in Resources',
      time: '15:40',
    },
  ],
};

const RAHUL: Conversation = {
  id: 'rahul',
  kind: 'direct',
  personId: 'rahul',
  updatedAt: -10,
  timeLabel: 'Yesterday',
  unread: 0,
  isNewPartner: false,
  hasOpened: true,
  isMarkedUnread: false,
  isArchived: false,
  isMuted: false,
  isBlocked: false,
  statusNote: 'Invitation sent for Sat 28 Nov at 10:00 AM',
  items: [
    { kind: 'date', id: 'r-d1', label: 'Yesterday', shortLabel: 'Yesterday' },
    {
      kind: 'text',
      id: 'r-1',
      from: 'rahul',
      text: 'Could we go over the respiratory physiology questions this weekend?',
      time: '18:02',
    },
    {
      kind: 'text',
      id: 'r-2',
      from: ME,
      text: 'Sure, I’ve sent you an invitation for Saturday morning.',
      time: '18:10',
      status: 'seen',
    },
    {
      kind: 'invite',
      id: 'r-3',
      from: ME,
      time: '18:11',
      invite: {
        title: 'Respiratory physiology',
        when: 'Sat 28 Nov · 10:00 AM–11:00 AM your time · 60 min',
        short: 'Sat 28 Nov, 10:00 AM',
        meta: 'Final FRCA · with Rahul Patel',
        status: 'waiting',
      },
    },
  ],
};

const CHIDI_PRACTICE: ThreadItem = {
  kind: 'invite',
  id: 'c-1',
  from: 'chidi',
  time: '20:14',
  invite: {
    title: 'Exam practice',
    when: 'Tue 1 Dec · 7:00 PM–8:00 PM your time · 60 min',
    short: 'Tue 1 Dec, 7:00 PM',
    meta: 'Final FRCA · with Chidi Okafor',
    status: 'confirmed',
    isInCalendar: true,
  },
};

const CHIDI: Conversation = {
  id: 'chidi',
  kind: 'direct',
  personId: 'chidi',
  updatedAt: -15,
  timeLabel: 'Fri',
  unread: 0,
  isNewPartner: false,
  hasOpened: true,
  isMarkedUnread: false,
  isArchived: false,
  isMuted: false,
  isBlocked: false,
  statusNote: 'Exam practice on Tue 1 Dec at 7:00 PM',
  items: [
    { kind: 'date', id: 'c-d1', label: 'Friday 20 Nov', shortLabel: 'Fri 20 Nov' },
    CHIDI_PRACTICE,
    {
      kind: 'text',
      id: 'c-2',
      from: 'chidi',
      text: 'Thanks for the tips, see you Tuesday',
      time: '20:31',
    },
  ],
};

/** The "invitation" state: Chidi has just asked for a longer mock on Sunday. */
const CHIDI_INVITING: Conversation = {
  ...CHIDI,
  updatedAt: 1641,
  timeLabel: '16:41',
  unread: 1,
  items: [
    { kind: 'date', id: 'c-d1', label: 'Friday 20 Nov', shortLabel: 'Fri 20 Nov' },
    CHIDI_PRACTICE,
    { ...TODAY, id: 'c-d2' },
    {
      kind: 'text',
      id: 'c-3',
      from: 'chidi',
      text: 'Fancy a longer mock this weekend?',
      time: '16:40',
    },
    {
      kind: 'invite',
      id: 'c-4',
      from: 'chidi',
      time: '16:41',
      invite: {
        title: 'Mock exam (90 min)',
        when: 'Sun 6 Dec · 2:00 PM–3:30 PM your time · 90 min',
        short: 'Sun 6 Dec, 2:00 PM',
        meta: 'Final FRCA · with Chidi Okafor',
        status: 'pending',
      },
    },
  ],
};

const GRACE: Conversation = {
  id: 'grace',
  kind: 'direct',
  personId: 'grace',
  updatedAt: -20,
  timeLabel: 'Today',
  unread: 0,
  isNewPartner: true,
  hasOpened: false,
  isMarkedUnread: false,
  isArchived: false,
  isMuted: false,
  isBlocked: false,
  items: [],
  starterNote:
    'Grace is preparing for Final FRCA and wants to practise Pharmacology. Say hello or invite Grace to a session.',
  starters: [
    'Hi Grace! When are you usually free?',
    'Want to do a Pharmacology practice this week?',
  ],
};

const BEN: Conversation = {
  id: 'ben',
  kind: 'direct',
  personId: 'ben',
  updatedAt: -400,
  timeLabel: '4 Nov',
  unread: 0,
  isNewPartner: false,
  hasOpened: true,
  isMarkedUnread: false,
  isArchived: false,
  isMuted: false,
  isBlocked: false,
  items: [
    { kind: 'date', id: 'b-d1', label: 'Wednesday 4 Nov', shortLabel: 'Wed 4 Nov' },
    {
      kind: 'text',
      id: 'b-1',
      from: ME,
      text: 'Thanks for the ICM session!',
      time: '21:02',
      status: 'seen',
    },
    { kind: 'text', id: 'b-2', from: 'ben', text: 'Good luck with ICM!', time: '21:05' },
    {
      kind: 'text',
      id: 'b-3',
      from: 'ben',
      text: 'Can you share your RCoA login so I can see the question bank?',
      time: '21:07',
    },
  ],
};

export const SAMPLE_CONVERSATIONS: readonly Conversation[] = [
  SARAH,
  GROUP,
  RAHUL,
  CHIDI,
  GRACE,
  BEN,
];

/** The "invitation" state: Chidi's Sunday mock waits for an answer. */
export function withInvite(conversations: readonly Conversation[]): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === CHIDI.id ? CHIDI_INVITING : conversation,
  );
}

/** The "message failed" state: a note to Sarah that didn't go while offline. */
export function withFailedMessage(conversations: readonly Conversation[]): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === SARAH.id
      ? {
          ...conversation,
          typing: undefined,
          updatedAt: 1644,
          timeLabel: '16:33',
          items: [
            ...conversation.items,
            {
              kind: 'text',
              id: 's-failed',
              from: ME,
              text: 'Running 5 minutes late, sorry!',
              time: '16:44',
              status: 'failed',
            },
          ],
        }
      : conversation,
  );
}

export function isMessage(item: ThreadItem): item is MessageItem {
  return item.kind === 'text' || item.kind === 'invite' || item.kind === 'resource';
}

/** Counts as unread: new messages, marked unread, or a new partner not opened yet. */
export function isUnread(conversation: Conversation): boolean {
  return (
    conversation.unread > 0 ||
    conversation.isMarkedUnread ||
    (conversation.isNewPartner && !conversation.hasOpened)
  );
}

export function titleOf(conversation: Conversation): string {
  if (conversation.group) return conversation.group.name;
  return conversation.personId ? personOf(conversation.personId).name : '';
}

export function avatarOf(conversation: Conversation): {
  initials: string;
  tone: AvatarTone;
  /** The person's profile photo; null for groups and people without one. */
  photoUrl: string | null;
  isOnline: boolean;
  /** Whether online status is known (it isn't with the API yet): hides the dot. */
  hasPresence: boolean;
} {
  if (conversation.group) {
    return {
      initials: conversation.group.initials,
      tone: conversation.group.tone,
      photoUrl: null,
      isOnline: false,
      hasPresence: false,
    };
  }
  const person = conversation.personId ? personOf(conversation.personId) : null;
  // Blocking hides online status both ways, whatever the person's own setting says.
  const hasPresence = !conversation.isBlocked && (person?.hasPresence ?? false);
  return {
    initials: person?.initials ?? '',
    tone: person?.tone ?? 'blue',
    photoUrl: person?.photoUrl ?? null,
    isOnline: hasPresence && (person?.isOnline ?? false),
    hasPresence,
  };
}

/** The avatar's dot: online, offline (last seen), or none (groups, hidden or blocked). */
export type PresenceState = 'online' | 'offline' | null;

export function presenceOf(conversation: Conversation): PresenceState {
  if (conversation.kind !== 'direct') return null;
  const avatar = avatarOf(conversation);
  if (!avatar.hasPresence) return null;
  return avatar.isOnline ? 'online' : 'offline';
}

/**
 * When someone offline was last seen, in words ("12 min ago", "yesterday at 09:30"), worked
 * out from the time when known so it stays right as minutes pass; null when not known (they
 * show as "Offline").
 */
export function lastSeenWordsOf(
  person: Pick<Person, 'lastSeen' | 'lastSeenMs'>,
  now: number = Date.now(),
): string | null {
  if (typeof person.lastSeenMs === 'number') return lastSeenOf(person.lastSeenMs, now);
  return person.lastSeen || null;
}

/**
 * The status words for a one-to-one conversation, the same as Find partners shows them:
 * "Online", "Last seen 12 min ago" or "Offline"; null when hidden (by either of you),
 * blocked, or a group.
 */
export function presenceTextOf(
  conversation: Conversation,
  words: PresenceWords,
  now: number = Date.now(),
): string | null {
  const presence = presenceOf(conversation);
  if (presence === null) return null;
  if (presence === 'online') return words.online;
  const person = conversation.personId ? personOf(conversation.personId) : null;
  const when = person ? lastSeenWordsOf(person, now) : null;
  return when ? words.lastSeen(when) : words.offline;
}

/**
 * The counts on the list's filters, all of unread conversations: All and Unread (the same
 * number, archived left out), Groups (unread group chats) and Archived (unread archived
 * chats, which only notify there).
 */
export function filterCounts(
  conversations: readonly Conversation[],
): Record<ConversationFilter, number> {
  const unread = filterConversations(conversations, 'unread');
  return {
    all: unread.length,
    unread: unread.length,
    groups: unread.filter((conversation) => conversation.kind === 'group').length,
    archived: filterConversations(conversations, 'archived').filter(isUnread).length,
  };
}

/** What the list row says under the name; the view words it ("You: …", "Chidi: …"). */
export type Preview =
  | { kind: 'new' }
  | { kind: 'text'; by: 'me' | 'other' | 'member'; firstName?: string; text: string }
  | { kind: 'file'; by: 'me' | 'other' | 'member'; firstName?: string; file: FileSummary }
  /** A Feed post sent without a note. */
  | { kind: 'sharedPost'; by: 'me' | 'other' | 'member'; firstName?: string }
  /** Someone's profile sent without a note. */
  | { kind: 'sharedProfile'; by: 'me' | 'other' | 'member'; firstName?: string }
  /** A reply to a story: theirs to yours (with its words), or yours to theirs. */
  | { kind: 'storyReply'; byMe: boolean; text: string }
  /** A message request you opened and haven't sent yet. */
  | { kind: 'requestDraft' }
  | { kind: 'invite'; byMe: boolean; short: string }
  | { kind: 'accepted'; short: string }
  | { kind: 'declined'; short: string }
  | { kind: 'blocked'; name: string }
  /** A group message from someone you blocked: its words aren't shown. */
  | { kind: 'fromBlocked' }
  | { kind: 'removed' }
  | { kind: 'deleted'; byMe: boolean }
  | { kind: 'none' };

export function previewOf(conversation: Conversation): Preview {
  if (conversation.isBlocked && conversation.personId) {
    return { kind: 'blocked', name: personOf(conversation.personId).name };
  }
  if (conversation.summary !== undefined) return livePreviewOf(conversation);
  const last = [...conversation.items].reverse().find((item) => item.kind !== 'date');
  if (!last) return conversation.isNewPartner ? { kind: 'new' } : { kind: 'none' };
  if (last.kind === 'system') {
    const invite = [...conversation.items]
      .reverse()
      .find((item): item is Extract<ThreadItem, { kind: 'invite' }> => item.kind === 'invite');
    if (invite?.invite.status === 'confirmed')
      return { kind: 'accepted', short: invite.invite.short };
    if (invite?.invite.status === 'declined')
      return { kind: 'declined', short: invite.invite.short };
    return { kind: 'none' };
  }
  if (last.kind === 'invite')
    return { kind: 'invite', byMe: last.from === ME, short: last.invite.short };
  if (last.kind === 'text' && last.isDeleted) return { kind: 'deleted', byMe: last.from === ME };
  if (last.kind === 'text' && last.isRemoved) return { kind: 'removed' };
  if (last.kind === 'text' && last.isFromBlocked) return { kind: 'fromBlocked' };
  if (last.kind === 'text' && last.story) {
    return { kind: 'storyReply', byMe: last.from === ME, text: last.text };
  }
  const text = last.kind === 'resource' ? last.title : last.text;
  if (last.from === ME) return { kind: 'text', by: 'me', text };
  if (conversation.kind === 'group') {
    return { kind: 'text', by: 'member', firstName: personOf(last.from).firstName, text };
  }
  return { kind: 'text', by: 'other', text };
}

/** Live conversations: the newest message the list knows about. */
function livePreviewOf(conversation: Conversation): Preview {
  const summary = conversation.summary;
  if (!summary) {
    if (conversation.request?.fromMe) return { kind: 'requestDraft' };
    return conversation.isNewPartner ? { kind: 'new' } : { kind: 'none' };
  }
  if (summary.isDeleted) return { kind: 'deleted', byMe: summary.fromMe };
  if (summary.text === null) return { kind: 'removed' };
  if (summary.isFromBlocked && !summary.fromMe) return { kind: 'fromBlocked' };
  const isMember = conversation.kind === 'group' && !summary.fromMe && summary.senderFirstName;
  const by = summary.fromMe ? 'me' : isMember ? 'member' : 'other';
  const firstName = isMember ? { firstName: summary.senderFirstName } : {};
  if (summary.isStoryReply) {
    return { kind: 'storyReply', byMe: summary.fromMe, text: summary.text };
  }
  if (!summary.text && summary.attachment) {
    return { kind: 'file', by, ...firstName, file: summary.attachment };
  }
  if (!summary.text && summary.isSharedPost) return { kind: 'sharedPost', by, ...firstName };
  if (!summary.text && summary.isSharedProfile) {
    return { kind: 'sharedProfile', by, ...firstName };
  }
  return { kind: 'text', by, ...firstName, text: summary.text };
}

/** A message request waiting for your answer: listed only under Message requests. */
export function isReceivedRequest(conversation: Conversation): boolean {
  return conversation.request?.fromMe === false;
}

export function filterConversations(
  conversations: readonly Conversation[],
  filter: ConversationFilter | 'requests',
): Conversation[] {
  const all = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  if (filter === 'requests') return all.filter(isReceivedRequest);
  const sorted = all.filter((conversation) => !isReceivedRequest(conversation));
  switch (filter) {
    case 'archived':
      return sorted.filter((conversation) => conversation.isArchived);
    case 'unread':
      return sorted.filter((conversation) => !conversation.isArchived && isUnread(conversation));
    case 'groups':
      return sorted.filter(
        (conversation) => !conversation.isArchived && conversation.kind === 'group',
      );
    default:
      return sorted.filter((conversation) => !conversation.isArchived);
  }
}

export type MessageMatch = { conversation: Conversation; message: MessageItem; text: string };

/** Search: conversations by name, and messages by their words, newest first. */
export function searchMessages(
  conversations: readonly Conversation[],
  query: string,
): { conversations: Conversation[]; messages: MessageMatch[] } {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return { conversations: [], messages: [] };
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  const byName = sorted.filter((conversation) =>
    titleOf(conversation).toLocaleLowerCase().includes(needle),
  );
  const messages = sorted.flatMap((conversation) =>
    conversation.items
      .filter(isMessage)
      // Messages from people you blocked stay out of search.
      .filter((message) => !(message.kind === 'text' && message.isFromBlocked))
      .map((message) => ({
        conversation,
        message,
        text:
          message.kind === 'text'
            ? message.text
            : message.kind === 'resource'
              ? message.title
              : message.invite.title,
      }))
      .filter((match) => match.text.toLocaleLowerCase().includes(needle))
      .reverse(),
  );
  return { conversations: byName, messages };
}

/** "4:46 PM" from the device clock: the time a message is sent. */
export function clockTime(date: Date = new Date()): string {
  return formatClockMinutes(date.getHours() * 60 + date.getMinutes());
}

export function parsePreview(value: string | string[] | undefined): MessagesPreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return (MESSAGES_PREVIEWS as readonly string[]).includes(raw ?? '')
    ? (raw as MessagesPreview)
    : 'default';
}
