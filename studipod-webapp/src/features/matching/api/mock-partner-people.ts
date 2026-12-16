import type {
  CandidateCard,
  CandidateProfile,
  FactorKey,
  Partner,
  PersonExam,
  Rating,
  Relation,
  RequestPerson,
} from './contract';

/**
 * Made-up people for the development mock (NEXT_PUBLIC_AUTH_MOCK=true, never in production
 * builds), so Discover, Home's Recommended partners and My partners show something
 * believable. With the API only real people appear.
 */

export const MOCK_EXAMS = [
  { id: 'final-frca', name: 'Final FRCA' },
  { id: 'primary-frca', name: 'Primary FRCA' },
] as const;

/** Exams only other people prepare for: a partner's exams list them as not shared. */
const OTHER_EXAMS: Record<string, string> = { 'mrcp-part-1': 'MRCP Part 1' };

const EXAM_NAMES: Record<string, string> = {
  ...Object.fromEntries(MOCK_EXAMS.map((exam) => [exam.id, exam.name])),
  ...OTHER_EXAMS,
};

/** The admin defaults (Matching › Configuration). */
export const MOCK_MINIMUM_SCORE = 40;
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
  /** The exam they match best on and the score. */
  examId: string;
  match: number;
  reasons: readonly string[];
  subjects: readonly string[];
  weakAreas: readonly string[];
  about: string | null;
  isOnline: boolean;
  sessions: number;
  joinedAt: string;
};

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
    examId: 'final-frca',
    match: 91,
    reasons: ['Same exam: Final FRCA', 'Strong in Pharmacology, your weak area'],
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
    examId: 'final-frca',
    match: 84,
    reasons: ['Same exam: Final FRCA', 'Free on the same evenings'],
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
    examId: 'primary-frca',
    match: 76,
    reasons: ['Same exam: Primary FRCA', 'Same timezone as you'],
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
    examId: 'final-frca',
    match: 58,
    reasons: ['Same exam: Final FRCA'],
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
    examId: 'primary-frca',
    match: 34,
    reasons: ['Same exam: Primary FRCA'],
    subjects: ['Anatomy'],
    weakAreas: ['Physiology'],
    about: null,
    isOnline: false,
    sessions: 0,
    joinedAt: '2026-12-08T20:45:00.000Z',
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
  examId: 'final-frca',
  match: 88,
  reasons: ['Same exam: Final FRCA', 'Free on the same evenings'],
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

export function examNameOf(id: string): string {
  return EXAM_NAMES[id] ?? id;
}

/** Their exams as you may see them: all of a partner's, else only the shared ones. */
export function mockExamsOf(person: MockPerson, myExamIds: readonly string[], all: boolean) {
  return person.exams.flatMap((exam): PersonExam[] => {
    const shared = myExamIds.includes(exam.id);
    if (!shared && !all) return [];
    return [{ id: exam.id, name: examNameOf(exam.id), date: monthLabel(exam.month), shared }];
  });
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
  };
}

export function mockCard(person: MockPerson, relation: Relation, now: Date): CandidateCard {
  return {
    ...mockRequestPerson(person),
    countryCode: person.countryCode,
    countryLabel: person.countryLabel,
    localTime: localTime(person.gmtOffset, now),
    rating: ratingFor(person.match),
    isOnline: person.isOnline,
    sessions: person.sessions,
    joinedAt: person.joinedAt,
    examId: person.examId,
    examName: examNameOf(person.examId),
    reasons: person.reasons.map((text) => ({ kind: 'check', text })),
    relation,
  };
}

const FACTOR_KEYS: readonly FactorKey[] = [
  'exam',
  'availability',
  'subjects',
  'weakAreas',
  'profession',
  'timezone',
];

export function mockProfile(
  person: MockPerson,
  relation: Relation,
  extras: {
    myExamIds: readonly string[];
    requestId: string | null;
    connectedSince: string | null;
    now: Date;
  },
): CandidateProfile {
  const isPartner = relation === 'connected';
  const choice = person.exams.find((exam) => exam.id === person.examId);
  return {
    ...mockCard(person, relation, extras.now),
    specialty: '',
    educationLevel: 'Postgraduate degree',
    languages: person.languages.map((language) => language.label),
    memberSince: person.joinedAt,
    exam: {
      id: person.examId,
      name: examNameOf(person.examId),
      date: monthLabel(choice?.month ?? null),
    },
    exams: mockExamsOf(person, extras.myExamIds, isPartner),
    about: person.about,
    subjects: [...person.subjects],
    weakAreas: [...person.weakAreas],
    factors: FACTOR_KEYS.map((key, index) => ({
      key,
      score: Math.max(0, Math.min(100, person.match + 6 - index * 3)),
      detail: key === 'exam' ? examNameOf(person.examId) : '',
    })),
    examDays: [],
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
  since: string,
  myExamIds: readonly string[],
): Partner {
  const { gmtOffset: _offset, match: _match, ...summary } = mockRequestPerson(person);
  return {
    ...summary,
    examName: examNameOf(person.examId),
    exams: mockExamsOf(person, myExamIds, true),
    since,
    sessions: person.sessions,
  };
}
