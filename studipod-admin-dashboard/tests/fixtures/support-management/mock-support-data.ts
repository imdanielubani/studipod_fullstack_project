import { personAt } from '@tests/fixtures/group-management/mock-groups-data';

import type {
  HistoryEntry,
  SupportAgent,
  ThreadEntry,
  TicketDetail,
  TicketPriority,
  TicketStatus,
  TicketTopic,
} from '@/features/support-management/api/contract';

/**
 * Sample tickets for the development API. The candidates are the same people as the users
 * mock (same ids), so their profiles open from here. adm_1 is the signed-in administrator.
 */
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const MOCK_AGENTS: ReadonlyArray<Omit<SupportAgent, 'open' | 'awaitingCandidate'>> = [
  {
    id: 'adm_1',
    name: 'Daniel Ubani',
    email: 'daniel.ubani@studipod.com',
    photoUrl: null,
    jobTitle: 'Head of Operations',
    isYou: true,
    roles: ['Super Admin'],
    resolvedLast7Days: 6,
    lastActiveAt: null,
  },
  {
    id: 'adm_2',
    name: 'Kemi Adeyemi',
    email: 'kemi.adeyemi@studipod.com',
    photoUrl: null,
    jobTitle: 'Support Lead',
    isYou: false,
    roles: ['Support'],
    resolvedLast7Days: 14,
    lastActiveAt: null,
  },
  {
    id: 'adm_3',
    name: 'Grace Okafor',
    email: 'grace.okafor@studipod.com',
    photoUrl: null,
    jobTitle: 'Support Agent',
    isYou: false,
    roles: ['Support'],
    resolvedLast7Days: 9,
    lastActiveAt: null,
  },
];

/** A 1×1 PNG, enough to show a screenshot preview in development. */
export const MOCK_PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  ),
  (char) => char.charCodeAt(0),
);

type Seed = {
  person: number;
  subject: string;
  body: string;
  topic: TicketTopic;
  priority: TicketPriority;
  status: TicketStatus;
  assignee: number | null;
  ageHours: number;
  overdue?: boolean;
  screenshot?: boolean;
  reply?: string;
};

const SEEDS: ReadonlyArray<Seed> = [
  {
    person: 0,
    subject: 'Video froze in my mock exam session',
    body: 'The video stopped after ten minutes and my partner could not hear me.',
    topic: 'video',
    priority: 'urgent',
    status: 'open',
    assignee: null,
    ageHours: 2,
    overdue: true,
    screenshot: true,
  },
  {
    person: 1,
    subject: 'Charged twice for Plus',
    body: 'I can see two payments for this month on my card statement.',
    topic: 'billing',
    priority: 'high',
    status: 'open',
    assignee: 0,
    ageHours: 1,
  },
  {
    person: 2,
    subject: 'Partner did not show up',
    body: 'My study partner missed our session again. What should I do?',
    topic: 'partners',
    priority: 'normal',
    status: 'awaiting-candidate',
    assignee: 1,
    ageHours: 20,
    reply: 'Sorry to hear that. You can report the missed session from the session page.',
  },
  {
    person: 3,
    subject: 'Cannot change my exam date',
    body: 'The exam date field will not save when I change it to March.',
    topic: 'exams',
    priority: 'normal',
    status: 'open',
    assignee: null,
    ageHours: 5,
    screenshot: true,
  },
  {
    person: 4,
    subject: 'Messages not sending',
    body: 'Every message I send shows a red warning.',
    topic: 'messages',
    priority: 'high',
    status: 'open',
    assignee: 2,
    ageHours: 6,
    overdue: true,
  },
  {
    person: 5,
    subject: 'How do I delete my account?',
    body: 'I passed my exam and want to delete my account.',
    topic: 'account',
    priority: 'low',
    status: 'resolved',
    assignee: 1,
    ageHours: 72,
    reply: 'Congratulations! You can delete it from Settings, Account.',
  },
  {
    person: 6,
    subject: 'Session booked in the wrong time zone',
    body: 'My session shows 3 AM but I booked it for 9 AM.',
    topic: 'sessions',
    priority: 'normal',
    status: 'open',
    assignee: null,
    ageHours: 9,
    overdue: true,
  },
  {
    person: 7,
    subject: 'Feature idea: flashcards',
    body: 'It would be great to have flashcards inside StudiPod.',
    topic: 'other',
    priority: 'low',
    status: 'closed',
    assignee: 2,
    ageHours: 240,
    reply: 'Thank you, we have shared this with the product team.',
  },
  {
    person: 8,
    subject: 'Camera not detected',
    body: 'StudiPod says no camera found, but it works in other apps.',
    topic: 'video',
    priority: 'high',
    status: 'awaiting-candidate',
    assignee: 0,
    ageHours: 30,
    reply: 'Please allow camera access in your browser settings and try again.',
  },
  {
    person: 9,
    subject: 'Refund for unused month',
    body: 'I forgot to cancel and did not use StudiPod last month.',
    topic: 'billing',
    priority: 'normal',
    status: 'open',
    assignee: 1,
    ageHours: 3,
  },
  {
    person: 10,
    subject: 'Verification email never arrived',
    body: 'I have checked spam and nothing is there.',
    topic: 'account',
    priority: 'urgent',
    status: 'open',
    assignee: null,
    ageHours: 0.5,
  },
  {
    person: 11,
    subject: 'Wrong exam in my profile',
    body: 'My profile shows PLAB 1 but I am preparing for PLAB 2.',
    topic: 'exams',
    priority: 'low',
    status: 'resolved',
    assignee: 2,
    ageHours: 100,
    reply: 'We have updated it for you.',
  },
];

const AGENT_PEOPLE = MOCK_AGENTS.map(({ id, name, photoUrl }) => ({ id, name, photoUrl }));

function seedTicket(seed: Seed, index: number, now: number): TicketDetail {
  const person = personAt(seed.person);
  const id = `0194b2c3-d4e5-7f60-8a9b-${(0x10000 + index).toString(16).padStart(12, '0')}`;
  const number = 1042 + index;
  const createdAt = new Date(now - seed.ageHours * HOUR_MS).toISOString();
  const assignee = seed.assignee === null ? null : (AGENT_PEOPLE[seed.assignee] ?? null);
  const repliedAt = seed.reply ? new Date(now - (seed.ageHours / 2) * HOUR_MS).toISOString() : null;
  const isOpen = seed.status === 'open';
  const candidate = { id: person.id, name: person.fullName, photoUrl: null };

  const thread: ThreadEntry[] = [
    {
      id,
      kind: 'candidate',
      author: candidate,
      body: seed.body,
      hasScreenshot: Boolean(seed.screenshot),
      createdAt,
    },
  ];
  const history: HistoryEntry[] = [
    {
      id: `${id}-created`,
      kind: 'created',
      actor: { kind: 'candidate', name: person.fullName },
      from: null,
      to: null,
      createdAt,
    },
  ];
  if (seed.reply && repliedAt && assignee) {
    thread.push({
      id: `${id}-reply`,
      kind: 'agent',
      author: assignee,
      body: seed.reply,
      hasScreenshot: false,
      createdAt: repliedAt,
    });
    history.unshift({
      id: `${id}-replied`,
      kind: 'replied',
      actor: { kind: 'administrator', name: assignee.name },
      from: null,
      to: null,
      createdAt: repliedAt,
    });
  }
  if (assignee) {
    history.splice(history.length - 1, 0, {
      id: `${id}-assigned`,
      kind: 'assigned',
      actor: { kind: 'administrator', name: 'Kemi Adeyemi' },
      from: null,
      to: assignee.name,
      createdAt: new Date(Date.parse(createdAt) + 5 * MINUTE_MS).toISOString(),
    });
  }
  const finishedAt = repliedAt ?? createdAt;

  return {
    id,
    number,
    reference: `TCK-${number}`,
    subject: seed.subject,
    topic: seed.topic,
    priority: seed.priority,
    status: seed.status,
    candidate: {
      ...candidate,
      email: person.email,
      reference: person.reference,
      status: 'active',
      joinedAt: new Date(now - 90 * DAY_MS).toISOString(),
      ticketCount: 1,
    },
    assignee,
    createdAt,
    lastActivityAt: repliedAt ?? createdAt,
    waitingSince: isOpen ? createdAt : null,
    overdue: Boolean(seed.overdue) && isOpen,
    replyCount: thread.length - 1,
    hasAttachments: Boolean(seed.screenshot),
    relatedSession:
      seed.topic === 'video' || seed.topic === 'sessions' ? 'PLAB 1 mock exam, 14 Dec' : null,
    deviceDetails: 'Chrome on Windows',
    firstRespondedAt: repliedAt,
    resolvedAt: seed.status === 'resolved' || seed.status === 'closed' ? finishedAt : null,
    closedAt: seed.status === 'closed' ? finishedAt : null,
    replyDueAt:
      isOpen && !repliedAt ? new Date(Date.parse(createdAt) + HOUR_MS).toISOString() : null,
    thread,
    history,
  };
}

export function seedTickets(now: number): TicketDetail[] {
  return SEEDS.map((seed, index) => seedTicket(seed, index, now));
}
