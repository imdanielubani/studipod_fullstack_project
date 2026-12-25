import { samplePhoto } from '@tests/fixtures/user-management/mock-photos';
import type {
  GroupDetail,
  GroupEventKind,
  GroupFlag,
  GroupReportReason,
  GroupPerson,
  GroupReport,
  GroupRole,
  GroupStatus,
  GroupVisibility,
} from '@/features/group-management/api/contract';

/**
 * Sample study groups for the development API. The candidates are the same people as the
 * users mock (same ids), so their profiles open from here, and the reports are cases in the
 * moderation mock, so they open there too.
 */
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
export const MEMBER_LIMIT = 50;

export const ADMINISTRATORS = {
  daniel: { id: 'adm_1', fullName: 'Daniel Ubani' },
  kemi: { id: 'adm_2', fullName: 'Kemi Adeyemi' },
} as const;

/** Index matches the users mock: full name and email. */
const PEOPLE: ReadonlyArray<[string, string]> = [
  ['Chiamaka Eze', 'chiamaka.eze@gmail.com'],
  ['Rahul Menon', 'rahul.menon@outlook.com'],
  ['Sofia Alvarez', 'sofia.alvarez@gmail.com'],
  ['Aisha Khan', 'aisha.khan@yahoo.com'],
  ['Tunde Bakare', 'tunde.bakare@gmail.com'],
  ['Fatima Bello', 'fatima.bello@yahoo.com'],
  ['Daniel Mensah', 'daniel.mensah@gmail.com'],
  ['Bilal Ahmed', 'bilal.ahmed@gmail.com'],
  ['Grace Wanjiru', 'grace.wanjiru@gmail.com'],
  ['Yuki Kato', 'yuki.kato@gmail.com'],
  ['Viktor Sand', 'viktor.sand@proton.me'],
  ['Lena Petrov', 'lena.petrov@gmail.com'],
  ['Sofia Rossi', 'sofia.rossi@gmail.com'],
  ['Kwame Asante', 'kwame.asante@gmail.com'],
];

const EXAMS: Record<string, string> = {
  'nmc-cbt': 'NMC CBT',
  'plab-1': 'PLAB 1',
  'usmle-1': 'USMLE Step 1',
  'aws-saa': 'AWS Solutions Architect',
  'acca-sbl': 'ACCA Strategic Business Leader',
};

export type MockPerson = GroupPerson & { email: string };

/** The same id the users mock gives the person at this index. */
export function personAt(index: number): MockPerson {
  const [fullName, email] = PEOPLE[index] ?? PEOPLE[0]!;
  const id = `0193a1b2-c3d4-7e5f-8a9b-${(0x2f81c0aa + index * 0x1111).toString(16).padStart(12, '0')}`;
  const words = fullName.split(' ');
  return {
    id,
    fullName,
    initials: `${words[0]?.[0] ?? ''}${words.at(-1)?.[0] ?? ''}`.toUpperCase(),
    photoUrl: samplePhoto(index),
    reference: `usr_${id.slice(-8)}`,
    email,
  };
}

export const PEOPLE_COUNT = PEOPLE.length;

/** "Final NMC CBT, March 2027" → "FN" (the backend's rule: first letters of two words). */
export function groupInitials(name: string): string {
  const words = name
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => /\p{L}/u.test(word))
    .slice(0, 2);
  const letters = words.map((word) => [...word][0] ?? '').join('');
  return (letters || name.trim().charAt(0)).toUpperCase();
}

type Seed = {
  name: string;
  description: string | null;
  exam: string | null;
  visibility: GroupVisibility;
  status: GroupStatus;
  /** Owner first. */
  members: ReadonlyArray<[number, GroupRole]>;
  daysOld: number;
  invitations: number;
  suspended?: { daysAgo: number; reason: string };
  deleted?: { daysAgo: number; by: number };
  updated?: { daysAgo: number; by: number };
  removed?: { daysAgo: number; person: number; reason: string };
  reports?: ReadonlyArray<Omit<GroupReport, 'createdAt'> & { hoursAgo: number }>;
  /** Reports about the group itself. */
  flags?: ReadonlyArray<{
    reason: GroupReportReason;
    details: string | null;
    reporter: number;
    hoursAgo: number;
    resolved?: { hoursAgo: number; by: keyof typeof ADMINISTRATORS; note: string };
  }>;
};

const SEEDS: ReadonlyArray<Seed> = [
  {
    name: 'Final NMC CBT, March 2027',
    description:
      'Nurses sitting the NMC CBT in March. We share practice questions and meet on Sunday evenings.',
    exam: 'nmc-cbt',
    visibility: 'open',
    status: 'active',
    members: [
      [0, 'owner'],
      [8, 'moderator'],
      [12, 'member'],
    ],
    daysOld: 3,
    invitations: 2,
    updated: { daysAgo: 1, by: 0 },
    flags: [
      {
        reason: 'harassment',
        details: 'The group description makes fun of nurses who failed the exam before.',
        reporter: 5,
        hoursAgo: 5,
      },
      {
        reason: 'spam',
        details: null,
        reporter: 11,
        hoursAgo: 40,
        resolved: {
          hoursAgo: 30,
          by: 'kemi',
          note: 'The group admin removed the course advert from the description.',
        },
      },
    ],
  },
  {
    name: 'PLAB 1 Lagos circle',
    description: 'Doctors in Lagos preparing for PLAB 1. Invite only, please ask Rahul.',
    exam: 'plab-1',
    visibility: 'inviteOnly',
    status: 'active',
    members: [
      [1, 'owner'],
      [3, 'moderator'],
      [5, 'member'],
      [7, 'member'],
    ],
    daysOld: 12,
    invitations: 1,
    reports: [
      {
        caseId: 'case_rpt-2053',
        number: 'RPT-2053',
        status: 'closed',
        reason: 'spam',
        severity: 'low',
        hoursAgo: 31,
      },
    ],
  },
  {
    name: 'USMLE Step 1 daily questions',
    description: 'One block of questions a day, explanations in the chat afterwards.',
    exam: 'usmle-1',
    visibility: 'open',
    status: 'active',
    members: [
      [2, 'owner'],
      [11, 'member'],
    ],
    daysOld: 20,
    invitations: 0,
    reports: [
      {
        caseId: 'case_rpt-2056',
        number: 'RPT-2056',
        status: 'submitted',
        reason: 'spam',
        severity: 'low',
        hoursAgo: 8,
      },
    ],
  },
  {
    name: 'AWS Solutions Architect weekend sprint',
    description: null,
    exam: 'aws-saa',
    visibility: 'open',
    status: 'suspended',
    members: [
      [4, 'owner'],
      [9, 'moderator'],
      [10, 'member'],
    ],
    daysOld: 34,
    invitations: 0,
    suspended: {
      daysAgo: 2,
      reason: 'Members kept sharing paid exam dumps in the group chat.',
    },
    removed: {
      daysAgo: 5,
      person: 6,
      reason: 'Posted the same course advert in the chat every day.',
    },
    reports: [
      {
        caseId: 'case_rpt-2057',
        number: 'RPT-2057',
        status: 'underReview',
        reason: 'offensive',
        severity: 'medium',
        hoursAgo: 6,
      },
    ],
  },
  {
    name: 'ACCA SBL case study club',
    description: 'Timed case studies every Wednesday, then we mark each other’s answers.',
    exam: 'acca-sbl',
    visibility: 'inviteOnly',
    status: 'active',
    members: [
      [13, 'owner'],
      [6, 'member'],
    ],
    daysOld: 41,
    invitations: 3,
    flags: [
      {
        reason: 'offensive',
        details: 'The group name is a rude joke about another exam board.',
        reporter: 2,
        hoursAgo: 14,
      },
    ],
  },
  {
    name: 'Night shift nurses revision',
    description:
      'For nurses who can only study after night shifts. Short sessions, early mornings.',
    exam: 'nmc-cbt',
    visibility: 'inviteOnly',
    status: 'active',
    members: [
      [8, 'owner'],
      [0, 'member'],
    ],
    daysOld: 55,
    invitations: 0,
  },
  {
    name: 'PLAB 1 mock exam marathon',
    description: 'Full mock exams under exam conditions.',
    exam: 'plab-1',
    visibility: 'open',
    status: 'deleted',
    members: [
      [3, 'owner'],
      [1, 'member'],
    ],
    daysOld: 70,
    invitations: 0,
    deleted: { daysAgo: 9, by: 3 },
  },
  {
    name: 'Morning study hall',
    description: 'Quiet company for anyone revising before work, whatever the exam.',
    exam: null,
    visibility: 'open',
    status: 'active',
    members: [
      [9, 'owner'],
      [1, 'member'],
      [13, 'member'],
    ],
    daysOld: 88,
    invitations: 0,
  },
];

/** The id of the sample group at this index (UUID shaped, like the backend's). */
export const groupIdAt = (index: number) =>
  `0193a0b4-6f1e-7c3a-9d2e-${(0x5b8f1a2c + index * 0x101).toString(16).padStart(12, '0')}`;

/** A sample group's id and name, for the moderation mock's study group reports. */
export function groupRefAt(index: number): { id: string; name: string } {
  return { id: groupIdAt(index), name: SEEDS[index]?.name ?? 'Study group' };
}

const ago = (now: number, ms: number) => new Date(now - ms).toISOString();

type Event = GroupDetail['history'][number];

function event(
  id: string,
  kind: GroupEventKind,
  at: string,
  parts: Partial<Pick<Event, 'actor' | 'administrator' | 'subject' | 'reason'>> = {},
): Event {
  return {
    id,
    kind,
    actor: null,
    administrator: null,
    subject: null,
    reason: null,
    at,
    ...parts,
  };
}

const plain = ({ id, fullName, initials, photoUrl, reference }: GroupPerson): GroupPerson => ({
  id,
  fullName,
  initials,
  photoUrl,
  reference,
});

/** Every sample group as the detail page would show it. */
export function seedGroups(now: number): GroupDetail[] {
  return SEEDS.map((seed, index): GroupDetail => {
    const id = groupIdAt(index);
    const createdAt = ago(now, seed.daysOld * DAY_MS);
    const members = seed.members.map(([person, role], position) => ({
      ...plain(personAt(person)),
      role,
      joinedAt: ago(now, (seed.daysOld - position * 0.5) * DAY_MS),
    }));
    const owner = members[0] ?? null;
    const history: Event[] = [
      event(`${id}-created`, 'created', createdAt, {
        actor: owner ? plain(personAt(seed.members[0]![0])) : null,
      }),
    ];
    if (seed.updated) {
      history.push(
        event(`${id}-updated`, 'updated', ago(now, seed.updated.daysAgo * DAY_MS), {
          actor: plain(personAt(seed.updated.by)),
        }),
      );
    }
    if (seed.removed) {
      history.push(
        event(`${id}-removed`, 'memberRemoved', ago(now, seed.removed.daysAgo * DAY_MS), {
          administrator: ADMINISTRATORS.daniel,
          subject: plain(personAt(seed.removed.person)),
          reason: seed.removed.reason,
        }),
      );
    }
    if (seed.suspended) {
      history.push(
        event(`${id}-suspended`, 'suspended', ago(now, seed.suspended.daysAgo * DAY_MS), {
          administrator: ADMINISTRATORS.kemi,
          reason: seed.suspended.reason,
        }),
      );
    }
    if (seed.deleted) {
      history.push(
        event(`${id}-deleted`, 'deleted', ago(now, seed.deleted.daysAgo * DAY_MS), {
          actor: plain(personAt(seed.deleted.by)),
        }),
      );
    }
    const reports = (seed.reports ?? []).map(({ hoursAgo, ...report }) => ({
      ...report,
      createdAt: ago(now, hoursAgo * HOUR_MS),
    }));
    const groupReports = (seed.flags ?? [])
      .map((flag, position): GroupFlag => ({
        id: `${id}-flag-${position}`,
        reason: flag.reason,
        details: flag.details,
        status: flag.resolved ? 'resolved' : 'open',
        createdAt: ago(now, flag.hoursAgo * HOUR_MS),
        reporter: plain(personAt(flag.reporter)),
        resolvedAt: flag.resolved ? ago(now, flag.resolved.hoursAgo * HOUR_MS) : null,
        resolvedBy: flag.resolved
          ? {
              id: ADMINISTRATORS[flag.resolved.by].id,
              fullName: ADMINISTRATORS[flag.resolved.by].fullName,
            }
          : null,
        resolutionNote: flag.resolved?.note ?? null,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const lastChange = history.at(-1)?.at ?? createdAt;
    return {
      id,
      name: seed.name,
      initials: groupInitials(seed.name),
      exam: seed.exam ? { id: seed.exam, name: EXAMS[seed.exam] ?? seed.exam } : null,
      visibility: seed.visibility,
      status: seed.status,
      owner: owner ? plain(owner) : null,
      memberCount: members.length,
      memberLimit: MEMBER_LIMIT,
      openReportCount:
        reports.filter((report) => report.status !== 'closed').length +
        groupReports.filter((flag) => flag.status === 'open').length,
      createdAt,
      description: seed.description,
      members,
      pendingInvitationsCount: seed.invitations,
      updatedAt: lastChange,
      suspension: seed.suspended
        ? { at: ago(now, seed.suspended.daysAgo * DAY_MS), reason: seed.suspended.reason }
        : null,
      deletedAt: seed.deleted ? ago(now, seed.deleted.daysAgo * DAY_MS) : null,
      history: [...history].reverse(),
      reports: [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      groupReports,
    };
  });
}

/** Owner emails, for searching by email as the backend does. */
export function emailOf(personId: string): string | null {
  for (let index = 0; index < PEOPLE_COUNT; index += 1) {
    const person = personAt(index);
    if (person.id === personId) return person.email;
  }
  return null;
}
