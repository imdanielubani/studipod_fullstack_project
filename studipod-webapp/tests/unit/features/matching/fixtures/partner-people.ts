import type {
  CandidateCard,
  CandidateProfile,
  CodeOption,
  FactorKey,
  MatchFactor,
  Partner,
  PartnersRules,
  Rating,
  Reason,
  Relation,
  RequestPerson,
  TimeWindow,
} from '@/features/matching/api/contract';

/**
 * Test fixtures for Find partners: made-up people for the unit tests only. The app itself has
 * no sample candidates (only real people appear in Find partners).
 */

/** States the fake API can answer with (like the old `?preview=` states). */
export type FixtureState =
  | 'default'
  | 'loading'
  | 'error'
  | 'empty'
  | 'unverified'
  | 'limit'
  | 'no-partners'
  | 'no-timezone'
  | 'no-schedule'
  | 'no-exams';

export const SAMPLE_EXAMS = [
  { id: 'final-frca', name: 'Final FRCA' },
  { id: 'primary-frca', name: 'Primary FRCA' },
];

export const SAMPLE_HOME_COUNTRY = 'GB';

export type SampleSlot = 'morning' | 'afternoon' | 'evening';
export type SampleExamDay = { date: string; slot: SampleSlot };

/** The study days the signed-in sample candidate picked, and everyone's unless set. */
export const SAMPLE_EXAM_DAYS: readonly SampleExamDay[] = [
  { date: '2027-09-14', slot: 'evening' },
  { date: '2027-09-16', slot: 'evening' },
];

/** The clock hours a sample study day uses, by part of the day. */
const SAMPLE_SLOT_TIMES: Record<SampleSlot, { start: string; end: string }> = {
  morning: { start: '09:00', end: '11:30' },
  afternoon: { start: '13:00', end: '16:00' },
  evening: { start: '18:00', end: '21:00' },
};

/** Everyone in the samples is on London time; September is summer time (GMT+1). */
export const SAMPLE_TIMEZONE = 'Europe/London';
const SUMMER_OFFSET_MS = 3_600_000;

function instantOf(date: string, time: string): string {
  return new Date(Date.parse(`${date}T${time}:00.000Z`) - SUMMER_OFFSET_MS).toISOString();
}

/** Study days as the backend sends them: their own clock, and the real moments. */
export function sampleWindows(days: readonly SampleExamDay[]): TimeWindow[] {
  return days.map(({ date, slot }) => {
    const { start, end } = SAMPLE_SLOT_TIMES[slot];
    return {
      date,
      slot,
      start,
      end,
      startsAt: instantOf(date, start),
      endsAt: instantOf(date, end),
    };
  });
}

/** The signed-in sample candidate, as the backend's filters see them. */
export const SAMPLE_VIEWER = {
  homeCountry: SAMPLE_HOME_COUNTRY,
  /** Europe/London in winter. */
  gmtOffset: 0 as number | null,
  examDays: SAMPLE_EXAM_DAYS,
};

/** Education levels: shown on a profile as who someone is, never a filter or a match factor. */
const EDUCATION_LEVELS: { id: string; label: string }[] = [
  { id: 'secondary', label: 'Secondary school' },
  { id: 'diploma', label: 'Diploma or certificate' },
  { id: 'bachelor', label: 'Bachelor’s degree' },
  { id: 'postgraduate', label: 'Postgraduate degree' },
  { id: 'doctorate', label: 'Doctorate' },
  { id: 'professional', label: 'Professional qualification' },
];

export const SAMPLE_OPTIONS: { languages: CodeOption[]; countries: CodeOption[] } = {
  languages: [
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'French' },
    { code: 'ig', label: 'Igbo' },
    { code: 'yo', label: 'Yoruba' },
    { code: 'ar', label: 'Arabic' },
  ],
  countries: [
    { code: 'GB', label: 'United Kingdom' },
    { code: 'NG', label: 'Nigeria' },
    { code: 'IE', label: 'Ireland' },
    { code: 'GH', label: 'Ghana' },
  ],
};

/** The backend's default rules (admin dashboard, Matching › Configuration). */
export const SAMPLE_RULES: PartnersRules = {
  pageSize: 6,
  sortOptions: ['best', 'online', 'sessions', 'newest'],
  nearTimezoneHours: 2,
  noteMaxLength: 300,
  requestExpiryDays: 7,
};

export const SAMPLE_WEEKLY_LIMIT = 5;

export type SampleSeed = {
  id: string;
  name: string;
  city: string;
  match: number;
  countryCode?: string;
  /** Hours from GMT; 0 when left out, null for someone who gave no timezone. */
  gmtOffset?: number | null;
  localTime?: string;
  isOnline?: boolean;
  /** Offline: when they were last seen (ISO). */
  lastSeenAt?: string;
  /** They turned off "Show my online status": never shown online. */
  hidesOnline?: boolean;
  /** The days they can study; SAMPLE_EXAM_DAYS when left out. */
  examDays?: readonly SampleExamDay[];
  /** They turned off "Show my availability": none of their study times are shared. */
  hidesAvailability?: boolean;
  sessions?: number;
  attendance?: { attended: number; booked: number };
  education?: string;
  languages?: string[];
  /** Joined order, newest last. */
  joined?: number;
  examId?: string;
  examDate?: string;
  about?: string;
  subjects?: string[];
  weakAreas?: string[];
  reasons?: Reason[];
  factors?: Partial<Record<FactorKey, string>>;
};

const SUBJECTS = [
  'Physics & clinical measurement',
  'Physiology',
  'Pharmacology',
  'Clinical anaesthesia',
  'Intensive care medicine',
];
const EXAM_WEEK = ['2027-09-13', '2027-09-14', '2027-09-15', '2027-09-16', '2027-09-17'];
const BASE_FACTORS: Record<FactorKey, { score: number; detail: string }> = {
  exam: { score: 100, detail: 'Same exam and month: Final FRCA, Sep 2027' },
  availability: { score: 80, detail: '4 study days in common' },
  subjects: { score: 80, detail: '4 subjects in common' },
  weakAreas: { score: 70, detail: 'Strong in Physics, your weak area' },
  timezone: { score: 100, detail: 'Same timezone (GMT+0)' },
};

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

export function ratingOf(percent: number): Rating {
  if (percent >= 85) return 'excellent';
  if (percent >= 75) return 'veryGood';
  if (percent >= 60) return 'good';
  return 'fair';
}

const countryLabel = (code: string) =>
  SAMPLE_OPTIONS.countries.find((entry) => entry.code === code)?.label ?? code;

const joinedAt = (order: number) => new Date(Date.UTC(2026, 2, 1 + order * 7)).toISOString();

export function sampleCard(seed: SampleSeed, relation: Relation = 'none'): CandidateCard {
  const countryCode = seed.countryCode ?? 'GB';
  const gmtOffset = seed.gmtOffset === undefined ? 0 : seed.gmtOffset;
  return {
    id: seed.id,
    name: seed.name,
    firstName: seed.name.split(' ')[0] ?? seed.name,
    initials: initialsOf(seed.name),
    photoUrl: null,
    profession: 'Medical doctor',
    city: seed.city,
    countryCode,
    countryLabel: countryLabel(countryCode),
    gmtOffset,
    localTime: gmtOffset === null ? '' : (seed.localTime ?? '16:45'),
    match: seed.match,
    rating: ratingOf(seed.match),
    isOnline: (seed.isOnline ?? false) && !seed.hidesOnline,
    lastSeenAt: seed.isOnline || seed.hidesOnline ? null : (seed.lastSeenAt ?? null),
    presenceVisible: !seed.hidesOnline,
    sessions: seed.sessions ?? 12,
    joinedAt: joinedAt(seed.joined ?? 0),
    examId: seed.examId ?? 'final-frca',
    examName: SAMPLE_EXAMS.find((exam) => exam.id === (seed.examId ?? 'final-frca'))?.name ?? '',
    matchKind: 'exact',
    theirExamId: seed.examId ?? 'final-frca',
    theirExamName:
      SAMPLE_EXAMS.find((exam) => exam.id === (seed.examId ?? 'final-frca'))?.name ?? '',
    categoryName: 'Anaesthetics',
    sharedExams: [{ id: 'final-frca', name: 'Final FRCA', primary: true }],
    sharedCount: 1,
    reasons: seed.reasons ?? [],
    relation,
  };
}

export function sampleProfile(
  seed: SampleSeed,
  relation: Relation = 'none',
  link: { connectedSince?: string; sessionsTogether?: number; requestId?: string } = {},
): CandidateProfile {
  const card = sampleCard(seed, relation);
  const examId = card.examId;
  const factors: MatchFactor[] = (Object.keys(BASE_FACTORS) as FactorKey[]).map((key) => ({
    key,
    score: BASE_FACTORS[key].score,
    detail: seed.factors?.[key] ?? BASE_FACTORS[key].detail,
  }));
  const education = seed.education ?? 'postgraduate';
  return {
    ...card,
    specialty: 'Anaesthetics',
    educationLevel: EDUCATION_LEVELS.find((entry) => entry.id === education)?.label ?? null,
    languages: (seed.languages ?? ['en']).map(
      (code) => SAMPLE_OPTIONS.languages.find((entry) => entry.code === code)?.label ?? code,
    ),
    memberSince: '2026-03-01T00:00:00.000Z',
    exam: {
      id: examId,
      name: SAMPLE_EXAMS.find((exam) => exam.id === examId)?.name ?? '',
      date: seed.examDate ?? 'Sep 2027',
    },
    exams: [
      {
        id: examId,
        name: SAMPLE_EXAMS.find((exam) => exam.id === examId)?.name ?? '',
        date: seed.examDate ?? 'Sep 2027',
        shared: true,
        related: false,
      },
    ],
    about:
      seed.about ??
      `Medical doctor in ${seed.city} sitting the Final FRCA in September 2027. I like structured practice with a timer and talking it through afterwards.`,
    subjects: seed.subjects ?? SUBJECTS,
    weakAreas: seed.weakAreas ?? ['Intensive care medicine'],
    factors,
    examDays: seed.hidesAvailability
      ? []
      : seed.examDays
        ? [...new Set(seed.examDays.map((day) => day.date))]
        : [...EXAM_WEEK],
    availability: seed.hidesAvailability
      ? { visible: false, timezone: null, windows: [] }
      : {
          visible: true,
          timezone: seed.gmtOffset === null ? null : SAMPLE_TIMEZONE,
          windows: sampleWindows(seed.examDays ?? SAMPLE_EXAM_DAYS),
        },
    attendance: seed.attendance ?? { attended: 11, booked: 12 },
    replyTime: '< 1 h',
    connectedSince: link.connectedSince ?? null,
    sessionsTogether: link.sessionsTogether ?? 0,
    requestId: link.requestId ?? null,
    // The sample people take message requests, as everyone does by default.
    canMessage: true,
  };
}

export function requestPerson(seed: SampleSeed): RequestPerson {
  const card = sampleCard(seed);
  return {
    id: card.id,
    name: card.name,
    firstName: card.firstName,
    initials: card.initials,
    photoUrl: card.photoUrl,
    profession: card.profession,
    city: card.city,
    gmtOffset: card.gmtOffset,
    match: card.match,
    isOnline: card.isOnline,
    lastSeenAt: card.lastSeenAt,
    presenceVisible: card.presenceVisible,
  };
}

/** Discover's pool. */
export const SAMPLE_CANDIDATES: readonly SampleSeed[] = [
  {
    id: 'ifeoma',
    name: 'Ifeoma Nwosu',
    city: 'Birmingham',
    match: 93,
    isOnline: true,
    sessions: 24,
    attendance: { attended: 23, booked: 24 },
    languages: ['en', 'ig'],
    joined: 3,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Strong in Physics, your weak area' },
      { kind: 'time', text: 'Tue & Thu evenings · Sat mornings' },
    ],
  },
  {
    id: 'tom',
    name: 'Tom Walker',
    city: 'Bristol',
    match: 90,
    isOnline: true,
    hidesOnline: true,
    sessions: 9,
    joined: 6,
    subjects: ['Pharmacology', 'Physiology', 'Clinical anaesthesia'],
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Same subject: Pharmacology' },
      { kind: 'time', text: 'Sat & Sun mornings' },
    ],
    factors: { subjects: '3 subjects in common', weakAreas: 'Same weak area: ICM' },
  },
  {
    id: 'hannah',
    name: 'Hannah Lewis',
    city: 'Glasgow',
    match: 87,
    sessions: 15,
    joined: 2,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Same timezone (GMT+0)' },
      { kind: 'time', text: 'Mon & Thu evenings' },
    ],
  },
  {
    id: 'aisha',
    name: 'Aisha Rahman',
    city: 'Cardiff',
    match: 85,
    sessions: 7,
    joined: 7,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Not weak in Paediatric anaesthesia' },
      { kind: 'time', text: 'Mon & Wed evenings' },
    ],
  },
  {
    id: 'james',
    name: 'James Mitchell',
    city: 'Newcastle',
    match: 84,
    sessions: 24,
    joined: 1,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: '24 sessions completed' },
      { kind: 'time', text: 'Tue evenings · Sun afternoons' },
    ],
  },
  {
    id: 'oluwaseun',
    name: 'Oluwaseun Bello',
    city: 'Lagos',
    countryCode: 'NG',
    gmtOffset: 1,
    localTime: '17:45',
    match: 82,
    sessions: 5,
    examDays: [],
    joined: 8,
    languages: ['en', 'yo'],
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: '1 hour ahead of you' },
      { kind: 'time', text: 'Weekday evenings' },
    ],
    factors: { timezone: '1 hour ahead of you' },
  },
  {
    id: 'mei',
    name: 'Mei Chen',
    city: 'London',
    gmtOffset: null,
    match: 80,
    sessions: 3,
    joined: 9,
    subjects: ['Physics & clinical measurement', 'Physiology'],
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Same subject: Physics & clinical measurement' },
      { kind: 'time', text: 'Wed evenings · Sat afternoons' },
    ],
    factors: { timezone: 'Timezone not shared' },
  },
  {
    id: 'niamh',
    name: 'Niamh Keane',
    city: 'Dublin',
    countryCode: 'IE',
    match: 78,
    sessions: 11,
    examDays: [{ date: '2027-09-20', slot: 'morning' }],
    education: 'doctorate',
    joined: 4,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Physics & clinical measurement in common' },
      { kind: 'time', text: 'Sun mornings' },
    ],
  },
  {
    id: 'priya',
    name: 'Priya Sharma',
    city: 'Leicester',
    match: 76,
    sessions: 2,
    joined: 10,
    examId: 'primary-frca',
    reasons: [
      { kind: 'check', text: 'Same exam: Primary FRCA' },
      { kind: 'check', text: '3 subjects in common' },
      { kind: 'time', text: 'Weekday mornings' },
    ],
    factors: { exam: 'Same exam: Primary FRCA' },
  },
];

type PartnerSeed = { seed: SampleSeed; since: string; sessions: number };

/** Already partners, with when they connected and how many sessions they had together. */
export const SAMPLE_PARTNER_SEEDS: readonly PartnerSeed[] = [
  {
    seed: { id: 'chidi', name: 'Chidi Okafor', city: 'Leeds', match: 91, sessions: 24 },
    since: '2026-09-08T10:00:00.000Z',
    sessions: 7,
  },
  {
    seed: {
      id: 'sarah',
      name: 'Sarah Kelly',
      city: 'Manchester',
      match: 88,
      isOnline: true,
      sessions: 24,
    },
    since: '2026-09-21T10:00:00.000Z',
    sessions: 6,
  },
  {
    seed: { id: 'rahul', name: 'Rahul Patel', city: 'Edinburgh', match: 86, sessions: 24 },
    since: '2026-10-05T10:00:00.000Z',
    sessions: 4,
  },
  {
    seed: { id: 'ben', name: 'Ben Turner', city: 'London', match: 79, sessions: 24 },
    since: '2026-10-19T10:00:00.000Z',
    sessions: 2,
  },
];

type RequestSeed = {
  seed: SampleSeed;
  note: string;
  hoursAgo: number;
  /** Times they suggested with the request (their own study days). */
  times?: readonly SampleExamDay[];
};

/** Requests waiting for the signed-in candidate. */
export const SAMPLE_REQUEST_SEEDS: readonly RequestSeed[] = [
  {
    seed: {
      id: 'grace',
      name: 'Grace Eze',
      city: 'Nottingham',
      match: 88,
      examDays: [
        { date: '2027-09-14', slot: 'evening' },
        { date: '2027-09-18', slot: 'morning' },
      ],
    },
    note: 'Hi Daniel, we’re both sitting the Final FRCA in September. Want to practise Pharmacology together?',
    hoursAgo: 2,
    times: [
      { date: '2027-09-14', slot: 'evening' },
      { date: '2027-09-18', slot: 'morning' },
    ],
  },
  {
    seed: { id: 'kwame', name: 'Kwame Asante', city: 'Accra', countryCode: 'GH', match: 81 },
    note: 'Hello! Looking for evening practice partners.',
    hoursAgo: 26,
  },
];

export function samplePartner(entry: PartnerSeed): Partner {
  const card = sampleCard(entry.seed, 'connected');
  return {
    id: card.id,
    name: card.name,
    firstName: card.firstName,
    initials: card.initials,
    photoUrl: null,
    profession: card.profession,
    city: card.city,
    examName: 'Final FRCA',
    exams: [
      { id: 'final-frca', name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
      { id: 'mrcp-part-1', name: 'MRCP Part 1', date: null, shared: false, related: false },
    ],
    since: entry.since,
    sessions: entry.sessions,
    isOnline: card.isOnline,
    lastSeenAt: card.lastSeenAt,
    presenceVisible: card.presenceVisible,
  };
}

export const SAMPLE_PARTNERS: readonly Partner[] = SAMPLE_PARTNER_SEEDS.map(samplePartner);
