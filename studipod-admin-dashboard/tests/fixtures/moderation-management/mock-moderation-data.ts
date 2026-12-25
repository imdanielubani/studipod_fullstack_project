import { groupRefAt } from '@tests/fixtures/group-management/mock-groups-data';

import {
  REPEATED_BLOCKS,
  SEVERITY_OF_REASON,
  type AdminRef,
  type BlockContext,
  type BlockSource,
  type CaseBlock,
  type CaseDetail,
  type CaseKind,
  type DecisionKind,
  type ModerationPerson,
  type PersonStatus,
  type ReasonCategory,
  type ReportSource,
  type Severity,
} from '@/features/moderation-management/api/contract';

/**
 * Sample data for the development moderation API. The candidates are the same people
 * as the users mock (same ids), so their profiles open from here. People who report
 * are never named, only counted.
 */
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export const ME: AdminRef = { id: 'adm_1', fullName: 'Daniel Ubani' };
export const KEMI: AdminRef = { id: 'adm_2', fullName: 'Kemi Adeyemi' };
export const TOBI: AdminRef = { id: 'adm_5', fullName: 'Tobi Okonkwo' };
export const ASSIGNEES: AdminRef[] = [ME, KEMI, TOBI];

const PEOPLE: Array<[string, string, PersonStatus]> = [
  // index matches the users mock: full name, email, status
  ['Chiamaka Eze', 'chiamaka.eze@gmail.com', 'active'],
  ['Rahul Menon', 'rahul.menon@outlook.com', 'active'],
  ['Sofia Alvarez', 'sofia.alvarez@gmail.com', 'active'],
  ['Aisha Khan', 'aisha.khan@yahoo.com', 'active'],
  ['Tunde Bakare', 'tunde.bakare@gmail.com', 'active'],
  ['Fatima Bello', 'fatima.bello@gmail.com', 'pending'],
  ['Daniel Mensah', 'daniel.mensah@gmail.com', 'suspended'],
  ['Bilal Ahmed', 'bilal.ahmed@outlook.com', 'active'],
  ['Grace Wanjiru', 'grace.wanjiru@gmail.com', 'active'],
  ['Yuki Kato', 'yuki.kato@gmail.com', 'active'],
  ['Viktor Sand', 'viktor.sand@outlook.com', 'blocked'],
  ['Lena Petrov', 'lena.petrov@gmail.com', 'active'],
  ['Sofia Rossi', 'sofia.rossi@gmail.com', 'active'],
  ['Kwame Asante', 'kwame.asante@gmail.com', 'active'],
];

function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const dot = domain.lastIndexOf('.');
  return `${local[0]}•••@${domain[0]}•••${domain.slice(dot)}`;
}

/** The same id the users mock gives the person at this index. */
export function personAt(index: number): ModerationPerson {
  const [fullName, email, status] = PEOPLE[index] ?? PEOPLE[0]!;
  const id = `0193a1b2-c3d4-7e5f-8a9b-${(0x2f81c0aa + index * 0x1111).toString(16).padStart(12, '0')}`;
  return {
    id,
    fullName,
    email: maskEmail(email),
    avatarUrl: null,
    shortId: `usr_${id.slice(-8)}`,
    status,
  };
}

export const PEOPLE_COUNT = PEOPLE.length;

export const SEVERITY_OF = SEVERITY_OF_REASON;
export const DUE_HOURS: Record<Severity, number> = { high: 4, medium: 24, low: 48 };
/** A case only blocks brought in is due after low reports. */
export const BLOCK_DUE_HOURS = 72;

/** A sample photo for a reported message (drawn inline, so the sample needs no storage). */
const SAMPLE_PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="#eef2f7"/><rect x="40" y="40" width="400" height="44" rx="6" fill="#c9d3e0"/><rect x="40" y="110" width="300" height="20" rx="4" fill="#dbe2ec"/><rect x="40" y="150" width="340" height="20" rx="4" fill="#dbe2ec"/><rect x="40" y="190" width="260" height="20" rx="4" fill="#dbe2ec"/></svg>',
)}`;

/** A one-page sample PDF for a reported message (inline, like the photo). */
const SAMPLE_PDF = `data:application/pdf;base64,${btoa(
  [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj',
    'trailer<</Root 1 0 R>>',
    '%%EOF',
  ].join('\n'),
)}`;

/** The sample study group each group chat report came from (index in the groups mock). */
const GROUP_OF_CASE: Record<string, number> = { 'RPT-2053': 1, 'RPT-2056': 2, 'RPT-2057': 3 };

const groupOf = (number: string, source: ReportSource) => {
  const index = GROUP_OF_CASE[number];
  return source === 'groups' && index !== undefined ? groupRefAt(index) : null;
};

export type MockCase = Omit<CaseDetail, 'can' | 'access' | 'isOverdue'>;
export type MockMessage = {
  id: string;
  text: string;
  hoursAgo: number;
  /** Changed by the sender after it was reported: what it said before, oldest first. */
  earlier?: Array<{ text: string; hoursAgo: number }>;
  /** Deleted for everyone by the sender this long ago. */
  deletedHoursAgo?: number;
  /** A photo or PDF sent with it. */
  file?: {
    kind: 'image' | 'pdf';
    name: string;
    sizeBytes: number;
    url: string;
    /** Null like a backend without download links: the console falls back to `url`. */
    downloadUrl: string | null;
  };
};

/** A block by a candidate filed on a case (who blocked is never shown). */
type BlockSeed = {
  source: BlockSource;
  hoursAgo: number;
  context?: BlockContext;
  /** Sent with a report ("Also block"). */
  withReport?: boolean;
  /** They unblocked this long ago; the entry stays. */
  unblockedHoursAgo?: number;
};

type OpenSeed = {
  number: string;
  kind: CaseKind;
  /** `blocked`: only blocks brought the case in. */
  reason: ReasonCategory | 'blocked';
  person: number;
  hoursAgo: number;
  assignee: AdminRef | null;
  reports?: Array<{ details: string | null; hoursAgo: number }>;
  escalated?: { by: AdminRef; hoursAgo: number; reason: string };
  decided?: { kind: DecisionKind; hoursAgo: number; note: string };
  messages?: MockMessage[];
  /** Reported from a study group's chat, or from session feedback. */
  source?: 'groups' | 'sessions';
  /** Blocks by different people filed on the case. */
  blocks?: BlockSeed[];
};

type ClosedSeed = {
  number: string;
  kind: CaseKind;
  reason: ReasonCategory;
  person: number;
  hoursAgo: number;
  by: AdminRef;
  decision: DecisionKind;
  note: string;
  days?: number;
  /** Reported from a study group's chat, or from session feedback. */
  source?: 'groups' | 'sessions';
};

const OPEN: OpenSeed[] = [
  {
    number: 'RPT-2047',
    kind: 'messages',
    reason: 'other',
    person: 7,
    hoursAgo: 30,
    assignee: TOBI,
    reports: [{ details: 'Keeps asking partners to send money for exam fees.', hoursAgo: 30 }],
    escalated: {
      by: TOBI,
      hoursAgo: 26,
      reason: 'May be asking several partners for money. Needs a Super Admin.',
    },
    messages: [
      {
        id: 'msg_2047_1',
        text: 'Can you lend me 200 for the exam fee? I pay back Friday.',
        hoursAgo: 40,
      },
      {
        id: 'msg_2047_2',
        text: 'Send it today please, the booking closes tonight.',
        hoursAgo: 34,
        file: {
          kind: 'pdf',
          name: 'exam-fee-invoice.pdf',
          sizeBytes: 96_256,
          url: SAMPLE_PDF,
          downloadUrl: SAMPLE_PDF,
        },
      },
    ],
  },
  {
    number: 'RPT-2059',
    kind: 'messages',
    reason: 'harassment',
    person: 4,
    hoursAgo: 2.5,
    assignee: ME,
    reports: [
      { details: null, hoursAgo: 2.5 },
      { details: 'He keeps messaging after I said no.', hoursAgo: 1.8 },
    ],
    messages: [
      {
        id: 'msg_2059_1',
        text: 'Why did you leave the session?',
        hoursAgo: 40,
        earlier: [
          { text: 'Why did you leave the session? You’re wasting my time.', hoursAgo: 39.8 },
        ],
      },
      {
        id: 'msg_2059_2',
        text: 'Answer me or I’ll post your name in every group.',
        hoursAgo: 13,
        deletedHoursAgo: 12,
      },
      {
        id: 'msg_2059_3',
        text: 'I know when your exam is. Don’t ignore me.',
        hoursAgo: 4.8,
        file: {
          kind: 'image',
          name: 'exam-timetable.png',
          sizeBytes: 184_320,
          url: SAMPLE_PHOTO,
          downloadUrl: null,
        },
      },
    ],
  },
  {
    number: 'RPT-2055',
    kind: 'user',
    reason: 'fake',
    person: 12,
    hoursAgo: 15,
    assignee: KEMI,
    reports: [
      {
        details: 'The photo is of someone else and the profession doesn’t match what she told me.',
        hoursAgo: 15,
      },
    ],
  },
  {
    number: 'RPT-2056',
    kind: 'messages',
    reason: 'spam',
    source: 'groups',
    person: 11,
    hoursAgo: 8,
    assignee: null,
    messages: [
      {
        id: 'msg_2056_1',
        text: 'Get guaranteed exam answers here, message me for the link.',
        hoursAgo: 9,
      },
    ],
  },
  {
    number: 'RPT-2057',
    kind: 'messages',
    reason: 'offensive',
    source: 'groups',
    person: 9,
    hoursAgo: 6,
    assignee: TOBI,
    messages: [
      { id: 'msg_2057_1', text: 'Your answers were stupid, honestly.', hoursAgo: 7 },
      { id: 'msg_2057_2', text: 'Don’t bother booking with me again.', hoursAgo: 6.5 },
    ],
  },
  {
    number: 'RPT-2058',
    kind: 'user',
    reason: 'noShow',
    person: 13,
    hoursAgo: 20,
    assignee: null,
    source: 'sessions',
    reports: [
      { details: 'Booked three sessions with me and never joined any of them.', hoursAgo: 20 },
    ],
  },
  {
    number: 'RPT-2060',
    kind: 'user',
    reason: 'offensive',
    person: 3,
    hoursAgo: 1,
    assignee: null,
    reports: [
      { details: 'Her profile bio has insulting words about other candidates.', hoursAgo: 1 },
    ],
    blocks: [{ source: 'partners', hoursAgo: 1, withReport: true }],
  },
  {
    number: 'RPT-2052',
    kind: 'messages',
    reason: 'harassment',
    person: 8,
    hoursAgo: 10,
    assignee: ME,
    decided: {
      kind: 'warn',
      hoursAgo: 1,
      note: 'Rude messages after a session, first time. A warning is enough.',
    },
    messages: [
      { id: 'msg_2052_1', text: 'You were useless today. Don’t message me.', hoursAgo: 11 },
    ],
  },
  {
    // Blocked by three different people this month: raised to high.
    number: 'RPT-2061',
    kind: 'user',
    reason: 'blocked',
    person: 11,
    hoursAgo: 120,
    assignee: null,
    reports: [],
    blocks: [
      { source: 'discover', hoursAgo: 120 },
      { source: 'messages', context: 'conversation', hoursAgo: 40 },
      { source: 'messages', context: 'messageRequest', hoursAgo: 3 },
    ],
  },
  {
    // One block from a conversation, unblocked later: stays low.
    number: 'RPT-2062',
    kind: 'user',
    reason: 'blocked',
    person: 2,
    hoursAgo: 26,
    assignee: null,
    reports: [],
    blocks: [{ source: 'messages', context: 'conversation', hoursAgo: 26, unblockedHoursAgo: 5 }],
  },
];

const CLOSED: ClosedSeed[] = [
  {
    number: 'RPT-2041',
    kind: 'messages',
    reason: 'harassment',
    person: 6,
    hoursAgo: 3,
    by: TOBI,
    decision: 'suspend',
    note: 'Threats in 3 private messages. Second report this year.',
  },
  {
    number: 'RPT-2053',
    kind: 'messages',
    reason: 'spam',
    source: 'groups',
    person: 5,
    hoursAgo: 25,
    by: KEMI,
    decision: 'warn',
    note: 'Sent the same course link to 6 partners.',
  },
  {
    number: 'RPT-2051',
    kind: 'messages',
    reason: 'offensive',
    person: 9,
    hoursAgo: 27,
    by: ME,
    decision: 'restrict',
    days: 7,
    note: 'Insults in two conversations after earlier advice.',
  },
  {
    number: 'RPT-2050',
    kind: 'user',
    reason: 'fake',
    person: 2,
    hoursAgo: 52,
    by: KEMI,
    decision: 'dismiss',
    note: 'Verified profile. The photo and profession match.',
  },
  {
    number: 'RPT-2049',
    kind: 'messages',
    reason: 'harassment',
    person: 10,
    hoursAgo: 70,
    by: TOBI,
    decision: 'block',
    note: 'Repeated threats to several partners after a suspension.',
  },
  {
    number: 'RPT-2048',
    kind: 'user',
    reason: 'fake',
    person: 3,
    hoursAgo: 75,
    by: KEMI,
    decision: 'dismiss',
    note: 'Profile checked. Nothing wrong.',
  },
  {
    number: 'RPT-2046',
    kind: 'messages',
    reason: 'offensive',
    person: 1,
    hoursAgo: 90,
    by: TOBI,
    decision: 'warn',
    note: 'Rude message after a cancelled session.',
  },
  {
    number: 'RPT-2045',
    kind: 'messages',
    reason: 'spam',
    person: 13,
    hoursAgo: 100,
    by: TOBI,
    decision: 'warn',
    note: 'Advertised a paid study group to partners.',
  },
  {
    number: 'RPT-2044',
    kind: 'user',
    reason: 'noShow',
    person: 0,
    hoursAgo: 150,
    by: ME,
    decision: 'dismiss',
    note: 'She was unwell and cancelled in time.',
  },
  {
    number: 'RPT-2043',
    kind: 'messages',
    reason: 'harassment',
    person: 8,
    hoursAgo: 220,
    by: KEMI,
    decision: 'restrict',
    days: 3,
    note: 'Kept messaging a partner who asked to stop.',
  },
  {
    number: 'RPT-2042',
    kind: 'user',
    reason: 'other',
    person: 11,
    hoursAgo: 290,
    by: TOBI,
    decision: 'dismiss',
    note: 'No rule broken.',
  },
  {
    number: 'RPT-1932',
    kind: 'messages',
    reason: 'spam',
    person: 4,
    hoursAgo: 180 * 24,
    by: KEMI,
    decision: 'dismiss',
    note: 'One message about a free webinar. Not spam.',
  },
];

/** Appeals: [case number, appeal number, hours ago, message, answer]. */
export const APPEAL_SEEDS: Array<{
  caseNumber: string;
  number: string;
  hoursAgo: number;
  message: string;
  answer?: { outcome: 'kept' | 'changed'; by: AdminRef; note: string; hoursAgo: number };
}> = [
  {
    caseNumber: 'RPT-2041',
    number: 'APL-104',
    hoursAgo: 2,
    message: 'My brother used my account that week. I didn’t send those messages.',
  },
  {
    caseNumber: 'RPT-2051',
    number: 'APL-103',
    hoursAgo: 20,
    message: 'I was upset after a bad session. It won’t happen again.',
  },
  {
    caseNumber: 'RPT-2049',
    number: 'APL-102',
    hoursAgo: 60,
    message: 'Please give me another chance.',
    answer: {
      outcome: 'kept',
      by: KEMI,
      note: 'Threats continued after the suspension. The block stays.',
      hoursAgo: 40,
    },
  },
  {
    caseNumber: 'RPT-2046',
    number: 'APL-101',
    hoursAgo: 80,
    message: 'The message was a joke between friends. She confirmed it in the chat.',
    answer: {
      outcome: 'changed',
      by: ME,
      note: 'The other candidate confirmed it was a joke. Warning removed.',
      hoursAgo: 70,
    },
  },
];

/** Who blocked whom: [blocked person, how many people blocked them]. */
export const BLOCK_SEEDS: Array<[number, number]> = [
  [7, 5],
  [10, 4],
  [4, 3],
  [11, 3],
  [9, 2],
  [1, 1],
  [5, 1],
];

const ago = (now: number, hours: number) => new Date(now - hours * HOUR_MS).toISOString();

function caseNumberValue(number: string): number {
  return Number(number.replace(/\D/g, ''));
}

export function seedCases(now: number): {
  cases: MockCase[];
  messages: Map<string, MockMessage[]>;
} {
  const messages = new Map<string, MockMessage[]>();
  const closed = CLOSED.map((seed): MockCase => {
    const subject = personAt(seed.person);
    const createdAt = ago(now, seed.hoursAgo + 6);
    const decidedAt = ago(now, seed.hoursAgo);
    const severity = SEVERITY_OF[seed.reason];
    const days = seed.decision === 'restrict' ? (seed.days ?? 7) : null;
    return {
      id: `case_${seed.number.toLowerCase()}`,
      number: seed.number,
      kind: seed.kind,
      reason: seed.reason,
      severity,
      subject,
      where: seed.kind === 'messages' ? 'privateMessages' : 'profile',
      assignee: seed.by,
      status: 'closed',
      dueAt: new Date(Date.parse(createdAt) + DUE_HOURS[severity] * HOUR_MS).toISOString(),
      createdAt,
      reportsCount: 1,
      reportersCount: 1,
      blocksCount: 0,
      blockersCount: 0,
      blocks: [],
      repeatedBlocks: false,
      repeatedBlocksAt: null,
      reports: [
        {
          id: `rep_${seed.number}`,
          reason: seed.reason,
          details: null,
          source: seed.source ?? (seed.kind === 'messages' ? 'messages' : 'partners'),
          createdAt,
          group: groupOf(seed.number, seed.source ?? 'messages'),
        },
      ],
      subjectStats: {
        earlierReports: 0,
        sessions: 8,
        blockedBy: 0,
        lastActiveAt: ago(now, 30),
        sessionsThisWeek: 1,
        hasBlocked: false,
      },
      evidence: {
        messages:
          seed.kind === 'messages'
            ? { count: 2, conversations: 1, from: createdAt, to: createdAt }
            : null,
        earlierCases: [],
      },
      escalation: null,
      decision: {
        id: `dec_${seed.number.toLowerCase()}`,
        kind: seed.decision,
        reasonCategory: seed.reason,
        note: seed.note,
        days,
        endsAt: days ? new Date(Date.parse(decidedAt) + days * DAY_MS).toISOString() : null,
        decidedBy: seed.by,
        createdAt: decidedAt,
        appealBy: new Date(Date.parse(decidedAt) + 14 * DAY_MS).toISOString(),
        appeal: null,
        reversedAt: null,
      },
      timeline: [
        { kind: 'submitted', at: createdAt, actor: CANDIDATE, note: null },
        {
          kind: 'assigned',
          at: ago(now, seed.hoursAgo + 3),
          actor: adminActor(seed.by),
          note: null,
        },
        { kind: 'decided', at: decidedAt, actor: adminActor(seed.by), note: seed.note },
        { kind: 'closed', at: decidedAt, actor: adminActor(seed.by), note: null },
      ],
    };
  });

  const open = OPEN.map((seed): MockCase => {
    const id = `case_${seed.number.toLowerCase()}`;
    const subject = personAt(seed.person);
    const createdAt = ago(now, seed.hoursAgo);
    const blocks = blocksOf(seed, now);
    const repeated = repeatedAt(seed, now);
    const severity = repeated ? 'high' : severityOfSeed(seed.reason);
    const reports = (seed.reports ?? [{ details: null, hoursAgo: seed.hoursAgo }]).map(
      (report, index) => ({
        id: `rep_${seed.number}_${index}`,
        reason: seed.reason,
        details: report.details,
        source:
          seed.source ?? (seed.kind === 'messages' ? ('messages' as const) : ('partners' as const)),
        createdAt: ago(now, report.hoursAgo),
        group: groupOf(seed.number, seed.source ?? 'messages'),
      }),
    );
    if (seed.messages) messages.set(id, seed.messages);
    const earlierCases = closed
      .filter((item) => item.subject.id === subject.id)
      .slice(0, 10)
      .map((item) => ({
        id: item.id,
        number: item.number,
        reason: item.reason,
        outcome:
          item.decision?.kind === 'dismiss'
            ? ('dismissed' as const)
            : (item.decision?.kind as Exclude<DecisionKind, 'dismiss'>),
        closedAt: item.decision?.createdAt ?? null,
        closedBy: item.decision?.decidedBy ?? null,
      }));
    const timeline: MockCase['timeline'] = [
      ...reports.map((report, index) => ({
        kind: index === 0 ? ('submitted' as const) : ('reportAdded' as const),
        at: report.createdAt,
        actor: CANDIDATE,
        note: null,
      })),
      // A block sent with a report adds no entry of its own: the report is the alert.
      ...blocks
        .filter((block) => !block.withReport)
        .map((block) => ({
          kind: 'blockAdded' as const,
          at: block.createdAt,
          actor: CANDIDATE,
          note: null,
        })),
      ...(repeated
        ? [
            {
              kind: 'repeatedBlocks' as const,
              at: repeated,
              actor: SYSTEM,
              note: `Blocked by ${REPEATED_BLOCKS.people} different people within ${REPEATED_BLOCKS.days} days.`,
            },
          ]
        : []),
    ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    if (seed.assignee) {
      timeline.push({
        kind: 'assigned',
        at: ago(now, seed.hoursAgo * 0.7),
        actor: adminActor(seed.assignee),
        note: null,
      });
    }
    if (seed.escalated) {
      timeline.push({
        kind: 'escalated',
        at: ago(now, seed.escalated.hoursAgo),
        actor: adminActor(seed.escalated.by),
        note: seed.escalated.reason,
      });
    }
    const decidedAt = seed.decided ? ago(now, seed.decided.hoursAgo) : null;
    if (seed.decided && decidedAt) {
      timeline.push({
        kind: 'decided',
        at: decidedAt,
        actor: adminActor(seed.assignee ?? ME),
        note: seed.decided.note,
      });
    }
    const msgs = seed.messages ?? [];
    return {
      id,
      number: seed.number,
      kind: seed.kind,
      reason: seed.reason,
      severity,
      subject,
      where: seed.kind === 'messages' ? 'privateMessages' : 'profile',
      assignee: seed.assignee,
      status: seed.decided
        ? 'decided'
        : seed.escalated
          ? 'escalated'
          : seed.assignee
            ? 'underReview'
            : 'submitted',
      dueAt: repeated
        ? new Date(Date.parse(repeated) + DUE_HOURS.high * HOUR_MS).toISOString()
        : new Date(
            Date.parse(createdAt) +
              (seed.reason === 'blocked' ? BLOCK_DUE_HOURS : DUE_HOURS[severity]) * HOUR_MS,
          ).toISOString(),
      createdAt,
      reportsCount: reports.length,
      reportersCount: reports.length,
      reports,
      blocksCount: blocks.length,
      blockersCount: blocks.length,
      blocks,
      repeatedBlocks: repeated !== null,
      repeatedBlocksAt: repeated,
      subjectStats: {
        earlierReports: earlierCases.length,
        sessions: 4 + seed.person * 2,
        blockedBy: BLOCK_SEEDS.find(([person]) => person === seed.person)?.[1] ?? 0,
        lastActiveAt: ago(now, 1 + (seed.person % 5)),
        sessionsThisWeek: seed.person % 3,
        hasBlocked: false,
      },
      evidence: {
        messages:
          msgs.length > 0
            ? {
                count: msgs.length,
                conversations: 1,
                from: ago(now, Math.max(...msgs.map((m) => m.hoursAgo))),
                to: ago(now, Math.min(...msgs.map((m) => m.hoursAgo))),
              }
            : null,
        earlierCases,
      },
      escalation: seed.escalated
        ? {
            reason: seed.escalated.reason,
            at: ago(now, seed.escalated.hoursAgo),
            by: seed.escalated.by,
            sentBack: null,
          }
        : null,
      decision:
        seed.decided && decidedAt
          ? {
              id: `dec_${seed.number.toLowerCase()}`,
              kind: seed.decided.kind,
              reasonCategory: seed.reason === 'blocked' ? 'other' : seed.reason,
              note: seed.decided.note,
              days: null,
              endsAt: null,
              decidedBy: seed.assignee ?? ME,
              createdAt: decidedAt,
              appealBy: new Date(Date.parse(decidedAt) + 14 * DAY_MS).toISOString(),
              appeal: null,
              reversedAt: null,
            }
          : null,
      timeline,
    };
  });

  const cases = [...open, ...closed].sort(
    (a, b) => caseNumberValue(b.number) - caseNumberValue(a.number),
  );
  return { cases, messages };
}

export const CANDIDATE = { type: 'candidate' as const, id: null, fullName: null };
export const SYSTEM = { type: 'system' as const, id: null, fullName: null };

function severityOfSeed(reason: ReasonCategory | 'blocked'): Severity {
  return reason === 'blocked' ? 'low' : SEVERITY_OF[reason];
}

/** Each seeded block as the case shows it; each one is a different person. */
function blocksOf(seed: OpenSeed, now: number): CaseBlock[] {
  return (seed.blocks ?? []).map((block, index) => ({
    id: `blk_${seed.number}_${index}`,
    source: block.source,
    context: block.context ?? null,
    group: null,
    withReport: block.withReport ?? false,
    createdAt: ago(now, block.hoursAgo),
    unblockedAt: block.unblockedHoursAgo === undefined ? null : ago(now, block.unblockedHoursAgo),
  }));
}

/** When the seed's blocks reached the repeated-blocks threshold, if they did. */
function repeatedAt(seed: OpenSeed, now: number): string | null {
  const recent = (seed.blocks ?? [])
    .filter((block) => block.hoursAgo <= REPEATED_BLOCKS.days * 24)
    .sort((a, b) => b.hoursAgo - a.hoursAgo);
  const reaching = recent[REPEATED_BLOCKS.people - 1];
  return reaching ? ago(now, reaching.hoursAgo) : null;
}

export function adminActor(admin: AdminRef) {
  return { type: 'admin' as const, id: admin.id, fullName: admin.fullName };
}

export { caseNumberValue, HOUR_MS, DAY_MS };
