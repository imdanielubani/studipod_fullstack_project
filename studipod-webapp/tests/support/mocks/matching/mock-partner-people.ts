import type {
  CandidateCard,
  CandidateProfile,
  FactorKey,
  Partner,
  PersonExam,
  Rating,
  Reason,
  Relation,
  RequestPerson,
} from '@/features/matching/api/contract';
import {
  MOCK_MY_MONTHS,
  MOCK_PRIMARY_EXAM_ID,
  categoryOf,
  examNameOf,
  type MockMatch,
} from './mock-matching';
import {
  DEFAULT_STUDY_PATTERNS,
  mockAvailability,
  mockStudyTimes,
  type MockStudyPattern,
} from './mock-study-times';

/**
 * Made-up people for the development mock (tests only, never in production
 * builds), so Discover, Home's Recommended partners and My partners show something
 * believable. With the API only real people appear.
 */

const RATINGS = { excellent: 85, veryGood: 75, good: 60 };

type ExamChoice = { id: string; month: string | null };

export type MockPerson = {
  id: string;
  name: string;
  profession: string;
  city: string;
  countryCode: string;
  countryLabel: string;
  gmtOffset: number | null;
  languages: readonly { code: string; label: string }[];
  /** Their exams, main one first. */
  exams: readonly ExamChoice[];
  /**
   * Settings › Privacy "Who can find you". Only "everyone" is shown to people on a related
   * exam (same category); "same-exam" only to people on one of their exams.
   */
  visibility: 'same-exam' | 'everyone';
  match: number;
  /** Why you match after the exam line (at most one), then when they're usually free. */
  reasons: readonly string[];
  usualTime?: string;
  subjects: readonly string[];
  weakAreas: readonly string[];
  about: string | null;
  isOnline: boolean;
  /** When they were last seen; left out: "Offline" with no time. */
  lastSeenAt?: string;
  /** They hide their online status: nothing is shown. */
  hidesPresence?: boolean;
  sessions: number;
  joinedAt: string;
  /** When they study (Availability); Monday and Wednesday evenings when left out. */
  study?: readonly MockStudyPattern[];
  /** Settings › Privacy "When you're usually free" off: their profile shows no times. */
  hidesAvailability?: boolean;
};

/** Their IANA time zone: the mock's people are in the UK or Ghana. */
export const timeZoneOf = (person: MockPerson): string =>
  person.countryCode === 'GH' ? 'Africa/Accra' : 'Europe/London';

/** Their study times still ahead, whatever their privacy choice. */
export const studyTimesOf = (person: MockPerson, now: Date) =>
  mockStudyTimes(person.study ?? DEFAULT_STUDY_PATTERNS, timeZoneOf(person), now);

const ENGLISH = { code: 'en', label: 'English' };
const YORUBA = { code: 'yo', label: 'Yoruba' };
const HINDI = { code: 'hi', label: 'Hindi' };

export const MOCK_PEOPLE: readonly MockPerson[] = [
  {
    id: 'mock-ifeoma-nwosu',
    name: 'Ifeoma Nwosu',
    profession: 'Medical doctor',
    city: 'Leeds',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    languages: [ENGLISH, YORUBA],
    exams: [{ id: 'final-frca', month: '2027-09' }],
    visibility: 'same-exam',
    match: 91,
    reasons: ['Strong in Pharmacology, your weak area'],
    usualTime: 'Usually free weekday evenings',
    study: [{ weekdays: [1, 2, 3, 4], slot: 'evening', start: '19:00', end: '21:30' }],
    subjects: ['Physiology', 'Pharmacology'],
    weakAreas: ['Physics'],
    about: 'Anaesthetics trainee in Leeds. Happy to be the examiner for viva practice.',
    isOnline: true,
    sessions: 6,
    joinedAt: '2026-09-02T09:00:00.000Z',
  },
  {
    id: 'mock-tom-walker',
    name: 'Tom Walker',
    profession: 'Medical doctor',
    city: 'Manchester',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    languages: [ENGLISH],
    exams: [
      { id: 'final-frca', month: '2027-09' },
      { id: 'primary-frca', month: '2027-03' },
    ],
    visibility: 'same-exam',
    match: 84,
    reasons: ['Free on the same evenings'],
    subjects: ['Physiology'],
    weakAreas: ['Pharmacology'],
    about: null,
    isOnline: false,
    sessions: 3,
    joinedAt: '2026-10-14T18:30:00.000Z',
  },
  {
    id: 'mock-hannah-lewis',
    name: 'Hannah Lewis',
    profession: 'Medical doctor',
    city: 'Bristol',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    languages: [ENGLISH],
    exams: [{ id: 'primary-frca', month: '2027-03' }],
    visibility: 'everyone',
    match: 76,
    reasons: ['Same timezone as you'],
    usualTime: 'Usually free early mornings',
    study: [{ weekdays: [2, 5, 6], slot: 'morning', start: '07:00', end: '10:00' }],
    subjects: ['Physics', 'Clinical measurement'],
    weakAreas: ['Statistics'],
    about: 'Prefers short sessions before work.',
    isOnline: false,
    sessions: 1,
    joinedAt: '2026-11-03T07:15:00.000Z',
  },
  {
    id: 'mock-kwame-mensah',
    name: 'Kwame Mensah',
    profession: 'Medical doctor',
    city: 'Accra',
    countryCode: 'GH',
    countryLabel: 'Ghana',
    gmtOffset: 0,
    languages: [ENGLISH],
    exams: [{ id: 'final-frca', month: null }],
    visibility: 'same-exam',
    match: 58,
    reasons: [],
    subjects: [],
    weakAreas: [],
    about: null,
    isOnline: true,
    sessions: 0,
    joinedAt: '2026-12-01T12:00:00.000Z',
  },
  {
    id: 'mock-priya-sharma',
    name: 'Priya Sharma',
    profession: 'Medical doctor',
    city: 'Birmingham',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    languages: [ENGLISH, HINDI],
    exams: [{ id: 'primary-frca', month: null }],
    visibility: 'same-exam',
    match: 34,
    reasons: [],
    hidesAvailability: true,
    subjects: ['Anatomy'],
    weakAreas: ['Physiology'],
    about: null,
    isOnline: false,
    sessions: 0,
    joinedAt: '2026-12-08T20:45:00.000Z',
  },
  // Related exams (Anaesthetics, like the viewer's): shown only because they chose everyone.
  {
    id: 'mock-amara-eze',
    name: 'Amara Eze',
    profession: 'Medical doctor',
    city: 'London',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    languages: [ENGLISH],
    exams: [{ id: 'edaic-part-1', month: '2027-06' }],
    visibility: 'everyone',
    match: 79,
    reasons: ['Free on the same evenings'],
    usualTime: 'Usually free Tue and Thu evenings',
    study: [{ weekdays: [2, 4], slot: 'evening', start: '18:30', end: '20:30' }],
    subjects: ['Physiology', 'Pharmacology'],
    weakAreas: ['Clinical measurement'],
    about: 'Sitting the EDAIC next summer. Keen on question banks and timed practice.',
    isOnline: true,
    sessions: 2,
    joinedAt: '2026-11-21T08:30:00.000Z',
  },
  {
    id: 'mock-grace-adeyemi',
    name: 'Grace Adeyemi',
    profession: 'Medical doctor',
    city: 'Manchester',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    languages: [ENGLISH, YORUBA],
    exams: [{ id: 'edaic-part-2', month: null }],
    visibility: 'everyone',
    match: 31,
    reasons: [],
    subjects: [],
    weakAreas: [],
    about: null,
    isOnline: false,
    sessions: 0,
    joinedAt: '2026-12-10T19:00:00.000Z',
  },
  // A related exam too, but they keep to their own exam: never shown to the viewer.
  {
    id: 'mock-daniel-boateng',
    name: 'Daniel Boateng',
    profession: 'Medical doctor',
    city: 'Kumasi',
    countryCode: 'GH',
    countryLabel: 'Ghana',
    gmtOffset: 0,
    languages: [ENGLISH],
    exams: [{ id: 'edaic-part-1', month: '2027-06' }],
    visibility: 'same-exam',
    match: 82,
    reasons: [],
    subjects: [],
    weakAreas: [],
    about: null,
    isOnline: false,
    sessions: 0,
    joinedAt: '2026-12-12T10:00:00.000Z',
  },
];

/** A partner already, connected on the Final FRCA; they prepare for MRCP Part 1 too. */
export const MOCK_PARTNER: MockPerson & { since: string } = {
  id: 'mock-chidi-obi',
  name: 'Chidi Obi',
  profession: 'Medical doctor',
  city: 'London',
  countryCode: 'GB',
  countryLabel: 'United Kingdom',
  gmtOffset: 0,
  languages: [ENGLISH],
  exams: [
    { id: 'final-frca', month: '2027-09' },
    { id: 'mrcp-part-1', month: '2027-05' },
  ],
  visibility: 'same-exam',
  match: 88,
  reasons: ['Free on the same evenings'],
  subjects: ['Physiology', 'Pharmacology'],
  weakAreas: ['Physics'],
  about: 'Weekday evenings work best for me.',
  isOnline: false,
  sessions: 4,
  joinedAt: '2026-08-20T10:00:00.000Z',
  since: '2026-11-20T19:00:00.000Z',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthLabel(month: string | null): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month ?? '');
  const name = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && name ? `${name} ${match[1]}` : null;
}

/**
 * Their exams as you may see them: all of a partner's, else only the shared ones and the
 * related ones (same category as one of yours, not shared).
 */
export function mockExamsOf(person: MockPerson, myExamIds: readonly string[], all: boolean) {
  const myCategories = new Set(myExamIds.map(categoryOf).filter(Boolean));
  return person.exams.flatMap((exam): PersonExam[] => {
    const shared = myExamIds.includes(exam.id);
    const category = categoryOf(exam.id);
    const related = !shared && category !== null && myCategories.has(category);
    if (!shared && !related && !all) return [];
    return [
      { id: exam.id, name: examNameOf(exam.id), date: monthLabel(exam.month), shared, related },
    ];
  });
}

/** The exam line first, as the API words it; then one more tick at most; then the time. */
function reasonsFor(person: MockPerson, match: MockMatch): Reason[] {
  const theirs = examNameOf(match.theirExamId);
  const category = categoryOf(match.theirExamId);
  const theirMonth = person.exams.find((exam) => exam.id === match.theirExamId)?.month ?? null;
  const sameMonth = theirMonth !== null && theirMonth === MOCK_MY_MONTHS[match.examId];
  const shared = match.sharedExamIds.map(examNameOf);
  const several =
    shared.length > 2
      ? `${shared.slice(0, 2).join(', ')} and ${shared.length - 2} more`
      : shared.join(' and ');
  const examLine =
    match.kind === 'category'
      ? `Preparing for a related exam: ${theirs}${category ? ` (${category})` : ''}`
      : shared.length > 1
        ? `Also preparing for ${several}`
        : `Also preparing for ${theirs}${sameMonth ? ` in ${monthLabel(theirMonth)}` : ''}`;
  return [
    { kind: 'check', text: examLine },
    ...person.reasons.slice(0, 1).map((text): Reason => ({ kind: 'check', text })),
    ...(person.usualTime ? [{ kind: 'time' as const, text: person.usualTime }] : []),
  ];
}

function ratingFor(match: number): Rating {
  if (match >= RATINGS.excellent) return 'excellent';
  if (match >= RATINGS.veryGood) return 'veryGood';
  if (match >= RATINGS.good) return 'good';
  return 'fair';
}

function localTime(offset: number | null, now: Date): string {
  if (offset === null) return '';
  const local = new Date(now.getTime() + offset * 3_600_000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

/**
 * Asked the viewer to be partners (Requests › Received), on the Final FRCA, with a note and
 * the times she's free that suit both. Waits in Requests, so Discover never lists her.
 */
export const MOCK_REQUESTER: MockPerson & { note: string; hoursAgo: number } = {
  id: 'mock-zainab-bello',
  name: 'Zainab Bello',
  profession: 'Medical doctor',
  city: 'Bristol',
  countryCode: 'GB',
  countryLabel: 'United Kingdom',
  gmtOffset: 0,
  languages: [ENGLISH],
  exams: [{ id: 'final-frca', month: '2027-09' }],
  visibility: 'same-exam',
  match: 86,
  reasons: ['Strong in Physiology, your weak area'],
  usualTime: 'Usually free Thursday evenings and Saturday mornings',
  study: [
    { weekdays: [4], slot: 'evening', start: '18:30', end: '21:00' },
    { weekdays: [6], slot: 'morning', start: '09:00', end: '12:00' },
  ],
  subjects: ['Physiology', 'Pharmacology', 'Physics'],
  weakAreas: ['Pharmacology'],
  about: 'Anaesthetics registrar in Bristol. I like a timed viva, then going through it together.',
  isOnline: true,
  sessions: 6,
  joinedAt: '2026-09-02T09:00:00.000Z',
  note: 'Hi, we’re both sitting the Final FRCA in September. Would you like to practise vivas together?',
  hoursAgo: 3,
};

export function mockRequestPerson(person: MockPerson): RequestPerson {
  return {
    id: person.id,
    name: person.name,
    firstName: person.name.split(' ')[0] ?? person.name,
    initials: initialsOf(person.name),
    photoUrl: null,
    profession: person.profession,
    city: person.city,
    gmtOffset: person.gmtOffset,
    match: person.match,
    ...mockPresence(person),
  };
}

/** Their status as the API words it: online, last seen, or hidden. */
function mockPresence(person: MockPerson) {
  const presenceVisible = !person.hidesPresence;
  const isOnline = presenceVisible && person.isOnline;
  return {
    isOnline,
    lastSeenAt: presenceVisible && !isOnline ? (person.lastSeenAt ?? null) : null,
    presenceVisible,
  };
}

export function mockCard(
  person: MockPerson,
  match: MockMatch,
  relation: Relation,
  now: Date,
): CandidateCard {
  return {
    ...mockRequestPerson(person),
    countryCode: person.countryCode,
    countryLabel: person.countryLabel,
    localTime: localTime(person.gmtOffset, now),
    rating: ratingFor(person.match),
    sessions: person.sessions,
    joinedAt: person.joinedAt,
    examId: match.examId,
    examName: examNameOf(match.examId),
    matchKind: match.kind,
    theirExamId: match.theirExamId,
    theirExamName: examNameOf(match.theirExamId),
    categoryName: categoryOf(match.theirExamId),
    sharedExams: match.sharedExamIds.map((id, index) => ({
      id,
      name: examNameOf(id),
      primary: index === 0 && id === MOCK_PRIMARY_EXAM_ID,
    })),
    sharedCount: match.sharedExamIds.length,
    reasons: reasonsFor(person, match),
    relation,
  };
}

const FACTOR_KEYS: readonly FactorKey[] = [
  'exam',
  'availability',
  'subjects',
  'weakAreas',
  'timezone',
];

export function mockProfile(
  person: MockPerson,
  match: MockMatch,
  relation: Relation,
  extras: {
    myExamIds: readonly string[];
    requestId: string | null;
    connectedSince: string | null;
    now: Date;
  },
): CandidateProfile {
  const isPartner = relation === 'connected';
  const choice = person.exams.find((exam) => exam.id === match.theirExamId);
  const availability = mockAvailability(
    studyTimesOf(person, extras.now),
    timeZoneOf(person),
    person.hidesAvailability === true,
  );
  return {
    ...mockCard(person, match, relation, extras.now),
    specialty: '',
    educationLevel: 'Postgraduate degree',
    languages: person.languages.map((language) => language.label),
    memberSince: person.joinedAt,
    exam: {
      id: match.theirExamId,
      name: examNameOf(match.theirExamId),
      date: monthLabel(choice?.month ?? null),
    },
    exams: mockExamsOf(person, extras.myExamIds, isPartner),
    about: person.about,
    subjects: [...person.subjects],
    weakAreas: [...person.weakAreas],
    factors: FACTOR_KEYS.map((key, index) => ({
      key,
      score: Math.max(0, Math.min(100, person.match + 6 - index * 3)),
      detail:
        key === 'exam'
          ? examNameOf(match.theirExamId)
          : key === 'availability'
            ? person.hidesAvailability
              ? 'Study days not shared'
              : `${Math.max(1, Math.round(person.match / 30))} study days in common`
            : '',
    })),
    examDays: [...new Set(availability.windows.map((window) => window.date))],
    availability,
    attendance: null,
    replyTime: null,
    connectedSince: extras.connectedSince,
    sessionsTogether: 0,
    requestId: extras.requestId,
    canMessage: true,
  };
}

export function mockPartner(
  person: MockPerson,
  match: MockMatch,
  since: string,
  myExamIds: readonly string[],
): Partner {
  const { gmtOffset: _offset, match: _match, ...summary } = mockRequestPerson(person);
  return {
    ...summary,
    examName: examNameOf(match.theirExamId),
    exams: mockExamsOf(person, myExamIds, true),
    since,
    sessions: person.sessions,
  };
}
