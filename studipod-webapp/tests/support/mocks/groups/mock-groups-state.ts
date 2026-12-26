import type {
  GroupPerson,
  GroupRole,
  GroupStatus,
  GroupVisibility,
} from '@/features/groups/api/contract';

/**
 * Study groups for the development mock (tests only), shared by the mock
 * Groups API and the mock Messages API so a group's chat appears and disappears with its
 * membership. Kept for the page load, like the other mocks.
 *
 * The seeded account (Daniel Ubani) is in three groups: "Final FRCA, Sep 2027" (a member),
 * "Pharmacology circle" (the owner, with an invitation waiting for Ben Turner) and "Night
 * shift revision" (suspended by StudiPod). Olivia Grant, whom they blocked, writes in two of
 * them, so those messages show collapsed. Ben Turner has invited them to "ICM viva
 * practice", and Discover lists open groups for Final FRCA and FFICM Final.
 */

export const MOCK_ME_ID = '0192f0c4-0000-7000-8000-000000000001';

/** The partners the mock Find partners API lists (only partners can be invited). */
export const MOCK_PARTNER_IDS: readonly string[] = [
  'chidi',
  'sarah',
  'rahul',
  'ben',
  'grace',
  'kwame',
];

/** Exams in the mock My exams, and every other exam a group can be for. */
export const MOCK_MY_EXAM_IDS: readonly string[] = ['gb-final-frca', 'gb-fficm-final'];
export const MOCK_EXAM_NAMES: Readonly<Record<string, string>> = {
  'gb-final-frca': 'Final FRCA',
  'gb-fficm-final': 'FFICM Final',
  'gb-primary-frca': 'Primary FRCA',
  'gb-plab-1': 'PLAB 1',
};

const NAMED: Readonly<Record<string, string>> = {
  [MOCK_ME_ID]: 'Daniel Ubani',
  chidi: 'Chidi Okafor',
  sarah: 'Sarah Kelly',
  rahul: 'Rahul Patel',
  ben: 'Ben Turner',
  grace: 'Grace Eze',
  kwame: 'Kwame Asante',
  mei: 'Mei Chen',
  james: 'James Mitchell',
  tunde: 'Tunde Bakare',
  amara: 'Amara Nwosu',
  olivia: 'Olivia Grant',
};

/**
 * People the seeded account blocked (the mock Find partners lists Olivia Grant as blocked):
 * the mock Messages API marks their group messages `senderBlockedByYou`.
 */
export const MOCK_BLOCKED_BY_ME: ReadonlySet<string> = new Set(['olivia']);

const FIRST = ['Priya', 'Oliver', 'Fatima', 'Liam', 'Hannah', 'Yusuf', 'Sophie', 'Ravi', 'Zainab'];
const LAST = ['Shah', 'Hughes', 'Bello', 'Walsh', 'Price', 'Adeyemi', 'Carter', 'Menon'];

/** Everyone else in the seeded groups: `p-0` … `p-71`, each with a full name. */
function fillerName(id: string): string | null {
  const match = /^p-(\d+)$/.exec(id);
  if (!match) return null;
  const index = Number(match[1]);
  return `${FIRST[index % FIRST.length]} ${LAST[Math.floor(index / FIRST.length) % LAST.length]}`;
}

/** "Final FRCA, Sep 2027" → "FF": the first letters of the first two words, like the API. */
export function groupInitials(name: string): string {
  const words = name
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => /\p{L}/u.test(word))
    .slice(0, 2);
  const letters = words.map((word) => [...word][0] ?? '').join('');
  return (letters || name.trim().charAt(0)).toUpperCase();
}

export function mockPerson(id: string): GroupPerson {
  const fullName = NAMED[id] ?? fillerName(id) ?? 'StudiPod candidate';
  const [firstName = fullName, ...rest] = fullName.split(' ');
  const lastName = rest.at(-1) ?? '';
  return {
    id,
    fullName,
    firstName,
    initials: `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase(),
    avatarUrl: null,
  };
}

export type StoredMember = { userId: string; role: GroupRole; joinedAt: number };
export type StoredInvitation = {
  id: string;
  userId: string;
  invitedBy: string;
  createdAt: number;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn';
};
export type StoredGroupMessage = { id: string; senderId: string; text: string; at: number };

export type StoredGroup = {
  id: string;
  name: string;
  description: string | null;
  examId: string | null;
  visibility: GroupVisibility;
  status: GroupStatus;
  createdAt: number;
  memberLimit: number;
  members: StoredMember[];
  invitations: StoredInvitation[];
  /** People removed from it: an open group needs a new invitation for them. */
  removedIds: Set<string>;
  /** People who reported it (one report each). */
  reportedBy: Set<string>;
  conversationId: string;
  /** Seeded chat; the mock Messages API keeps the chat from then on. */
  seedMessages: StoredGroupMessage[];
};

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

function fillers(from: number, count: number, now: number): StoredMember[] {
  return Array.from({ length: count }, (_, index) => ({
    userId: `p-${from + index}`,
    role: 'member' as const,
    joinedAt: now - (40 - (index % 30)) * DAY_MS,
  }));
}

function group(
  parts: Omit<StoredGroup, 'removedIds' | 'reportedBy' | 'memberLimit' | 'seedMessages'> & {
    seedMessages?: StoredGroupMessage[];
  },
): StoredGroup {
  return {
    memberLimit: 50,
    removedIds: new Set(),
    reportedBy: new Set(),
    seedMessages: [],
    ...parts,
  };
}

function seed(now: number): StoredGroup[] {
  const ago = (minutes: number) => now - minutes * MINUTE_MS;
  return [
    group({
      id: 'g-final-frca-sep-2027',
      name: 'Final FRCA, Sep 2027',
      description:
        'Candidates sitting the Final FRCA in September 2027. Weekly mocks, shared notes and moral support.',
      examId: 'gb-final-frca',
      visibility: 'open',
      status: 'active',
      createdAt: now - 60 * DAY_MS,
      conversationId: 'c-group-final-frca',
      members: [
        { userId: 'chidi', role: 'owner', joinedAt: now - 60 * DAY_MS },
        { userId: 'sarah', role: 'moderator', joinedAt: now - 55 * DAY_MS },
        { userId: MOCK_ME_ID, role: 'member', joinedAt: now - 20 * DAY_MS },
        { userId: 'rahul', role: 'member', joinedAt: now - 30 * DAY_MS },
        { userId: 'mei', role: 'member', joinedAt: now - 25 * DAY_MS },
        { userId: 'james', role: 'member', joinedAt: now - 22 * DAY_MS },
        { userId: 'olivia', role: 'member', joinedAt: now - 21 * DAY_MS },
      ],
      invitations: [],
      seedMessages: [
        {
          id: 'gm-1',
          senderId: 'mei',
          text: 'Has anyone found a good way to revise the physics of ultrasound?',
          at: ago(18 * 60),
        },
        {
          id: 'gm-2',
          senderId: 'james',
          text: 'I’m running a mock exam on Sunday at 14:00 if anyone’s free.',
          at: ago(17 * 60 + 50),
        },
        {
          id: 'gm-blocked',
          senderId: 'olivia',
          text: 'Message me privately for paid answers to this year’s papers.',
          at: ago(17 * 60 + 30),
        },
        { id: 'gm-3', senderId: MOCK_ME_ID, text: 'Count me in for Sunday.', at: ago(17 * 60) },
        {
          id: 'gm-4',
          senderId: 'sarah',
          text: '@Daniel Ubani I’ve pinned the physics notes in Resources. The Doppler section is the useful one.',
          at: ago(70),
        },
        {
          id: 'gm-5',
          senderId: 'chidi',
          text: 'Great work everyone. Thanks @James Mitchell for running Sunday’s mock, I’ll send the papers on Saturday.',
          at: ago(25),
        },
      ],
    }),
    group({
      id: 'g-pharmacology-circle',
      name: 'Pharmacology circle',
      description: 'Small group for pharmacology SOE practice, two evenings a week.',
      examId: 'gb-final-frca',
      visibility: 'inviteOnly',
      status: 'active',
      createdAt: now - 14 * DAY_MS,
      conversationId: 'c-group-pharmacology',
      members: [
        { userId: MOCK_ME_ID, role: 'owner', joinedAt: now - 14 * DAY_MS },
        { userId: 'rahul', role: 'moderator', joinedAt: now - 13 * DAY_MS },
        { userId: 'grace', role: 'member', joinedAt: now - 6 * DAY_MS },
      ],
      invitations: [
        {
          id: 'gi-ben',
          userId: 'ben',
          invitedBy: MOCK_ME_ID,
          createdAt: now - 2 * DAY_MS,
          status: 'pending',
        },
      ],
      seedMessages: [
        {
          id: 'gp-1',
          senderId: 'rahul',
          text: 'Tuesday 19:00 for induction agents?',
          at: ago(3 * 24 * 60),
        },
        { id: 'gp-2', senderId: MOCK_ME_ID, text: 'Works for me.', at: ago(3 * 24 * 60 - 5) },
        {
          id: 'gp-3',
          senderId: 'grace',
          text: 'Same. I’ll bring the propofol questions.',
          at: ago(2 * 24 * 60),
        },
      ],
    }),
    group({
      id: 'g-night-shift',
      name: 'Night shift revision',
      description: 'Quick questions between night shifts.',
      examId: 'gb-final-frca',
      visibility: 'open',
      status: 'suspended',
      createdAt: now - 40 * DAY_MS,
      conversationId: 'c-group-night-shift',
      members: [
        { userId: 'tunde', role: 'owner', joinedAt: now - 40 * DAY_MS },
        { userId: MOCK_ME_ID, role: 'member', joinedAt: now - 30 * DAY_MS },
        { userId: 'olivia', role: 'member', joinedAt: now - 28 * DAY_MS },
        ...fillers(0, 5, now),
      ],
      invitations: [],
      seedMessages: [
        {
          id: 'gn-1',
          senderId: 'tunde',
          text: 'Anyone awake for a few vivas?',
          at: ago(9 * 24 * 60),
        },
        {
          id: 'gn-2',
          senderId: 'olivia',
          text: 'I can sell you last year’s viva questions, message me.',
          at: ago(9 * 24 * 60 - 20),
        },
      ],
    }),
    group({
      id: 'g-icm-viva',
      name: 'ICM viva practice',
      description: 'Structured ICM vivas with a timer, Thursdays at 20:00.',
      examId: 'gb-fficm-final',
      visibility: 'inviteOnly',
      status: 'active',
      createdAt: now - 10 * DAY_MS,
      conversationId: 'c-group-icm',
      members: [
        { userId: 'ben', role: 'owner', joinedAt: now - 10 * DAY_MS },
        { userId: 'amara', role: 'moderator', joinedAt: now - 9 * DAY_MS },
        ...fillers(5, 4, now),
      ],
      invitations: [
        {
          id: 'gi-me-icm',
          userId: MOCK_ME_ID,
          invitedBy: 'ben',
          createdAt: now - 5 * 60 * MINUTE_MS,
          status: 'pending',
        },
      ],
    }),
    group({
      id: 'g-physics-club',
      name: 'Final FRCA physics club',
      description: 'Physics and clinical measurement, one topic a week with a short quiz.',
      examId: 'gb-final-frca',
      visibility: 'open',
      status: 'active',
      createdAt: now - 80 * DAY_MS,
      conversationId: 'c-group-physics',
      members: [
        { userId: 'amara', role: 'owner', joinedAt: now - 80 * DAY_MS },
        ...fillers(10, 13, now),
      ],
      invitations: [],
    }),
    group({
      id: 'g-soe-evenings',
      name: 'SOE practice, weekday evenings',
      description: 'Pairs rotate every week. Full for now, new spots open each term.',
      examId: 'gb-final-frca',
      visibility: 'open',
      status: 'active',
      createdAt: now - 120 * DAY_MS,
      conversationId: 'c-group-soe',
      members: [
        { userId: 'james', role: 'owner', joinedAt: now - 120 * DAY_MS },
        ...fillers(23, 49, now),
      ],
      invitations: [],
    }),
    group({
      id: 'g-fficm-2028',
      name: 'FFICM Final 2028',
      description: null,
      examId: 'gb-fficm-final',
      visibility: 'open',
      status: 'active',
      createdAt: now - 7 * DAY_MS,
      conversationId: 'c-group-fficm',
      members: [
        { userId: 'kwame', role: 'owner', joinedAt: now - 7 * DAY_MS },
        ...fillers(9, 7, now),
      ],
      invitations: [],
    }),
  ];
}

type MockGroupsState = { groups: StoredGroup[]; next: number };

let state: MockGroupsState | null = null;

/** The groups of this page load (seeded around the device clock on first use). */
export function mockGroupsState(now: number = Date.now()): MockGroupsState {
  state ??= { groups: seed(now), next: 0 };
  return state;
}

/** Tests start from the seed again. */
export function resetMockGroupsState(): void {
  state = null;
}

export function newMockId(prefix: string): string {
  const current = mockGroupsState();
  current.next += 1;
  return `${prefix}-${Date.now().toString(36)}-${current.next}`;
}
