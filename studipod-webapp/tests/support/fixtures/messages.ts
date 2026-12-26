import {
  ME,
  registerMessagePeople,
  type Conversation,
  type Person,
  type PersonId,
  type ThreadItem,
} from '@/features/messaging/lib/message-model';

/**
 * Messages test data: a few partners, a group chat and their conversations (design 16
 * "Messages"). Times are 24-hour labels for "today".
 */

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

/** Connected partners, in the order New message lists them (the newest first). */
export const PARTNER_IDS: readonly PersonId[] = ['grace', 'chidi', 'sarah', 'rahul', 'ben'];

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

/** The test chats, their messages already loaded (as after the thread's first fetch). */
export const SAMPLE_CONVERSATIONS: readonly Conversation[] = [
  SARAH,
  GROUP,
  RAHUL,
  CHIDI,
  GRACE,
  BEN,
].map((conversation) => ({ ...conversation, isLoaded: true }));

/** The "invitation" state: Chidi's Sunday mock waits for an answer. */
export function withInvite(conversations: readonly Conversation[]): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === CHIDI.id ? { ...CHIDI_INVITING, isLoaded: true } : conversation,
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

/** Registers the test people, so `personOf` knows them as if the API had sent them. */
export function registerSampleMessagePeople(): void {
  registerMessagePeople(Object.values(PEOPLE));
}
