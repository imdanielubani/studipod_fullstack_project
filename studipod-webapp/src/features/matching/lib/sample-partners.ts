import type { AvatarTone } from '@/features/app-shell/components/avatar';

/** Design states reachable with `?preview=` (UI only, on sample data). */
export const PARTNERS_PREVIEWS = [
  'default',
  'loading',
  'error',
  'empty',
  'unverified',
  'limit',
  'no-partners',
] as const;
export type PartnersPreview = (typeof PARTNERS_PREVIEWS)[number];

export const PARTNERS_TABS = ['discover', 'partners', 'requests'] as const;
export type PartnersTab = (typeof PARTNERS_TABS)[number];

export const SORT_OPTIONS = ['best', 'online', 'sessions', 'newest'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const TIMEZONE_RANGES = ['any', 'near', 'same'] as const;
export type TimezoneRange = (typeof TIMEZONE_RANGES)[number];

export const EDUCATION_LEVELS = [
  'secondary',
  'diploma',
  'bachelor',
  'postgraduate',
  'doctorate',
  'professional',
] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

export const LANGUAGES = ['en', 'fr', 'ig', 'yo', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

export const FILTER_COUNTRIES = ['all', 'GB', 'NG', 'IE'] as const;
export type CountryFilter = (typeof FILTER_COUNTRIES)[number];

/** Exams from the candidate's My exams list: the only ones Discover can search. */
export const MY_EXAMS = [
  { id: 'final-frca', name: 'Final FRCA' },
  { id: 'primary-frca', name: 'Primary FRCA' },
] as const;
export type MyExamId = (typeof MY_EXAMS)[number]['id'];

export const HOME_COUNTRY = 'GB';

/** Free plan's weekly request allowance. An example number until pricing is confirmed. */
export const WEEKLY_REQUEST_LIMIT = 5;

/** How many cards Discover shows before "Show more". */
export const PAGE_SIZE = 6;

/** A connection request's note; longer conversations belong in Messages. */
export const CONNECT_MESSAGE_MAX = 300;
export const REPORT_DETAILS_MAX = 500;

export type DiscoverFilters = {
  /** Chosen first: nothing is listed, and no other filter can be set, until there is one. */
  exam: MyExamId | null;
  matchSchedule: boolean;
  timezone: TimezoneRange;
  education: readonly EducationLevel[];
  language: Language;
  country: CountryFilter;
  onlyMyCountry: boolean;
};

export const DEFAULT_FILTERS: DiscoverFilters = {
  exam: 'final-frca',
  matchSchedule: true,
  timezone: 'near',
  education: [],
  language: 'en',
  country: 'all',
  onlyMyCountry: true,
};

/** What Reset goes back to: the usual filters, with the exam to choose again first. */
export const RESET_FILTERS: DiscoverFilters = { ...DEFAULT_FILTERS, exam: null };

/**
 * Filters narrowing the list, shown as "Filters · 3" and as chips on phones: the exam
 * (once chosen), the schedule, the timezone range, each level and a chosen country. "Only
 * my country" is a standing preference, so it isn't counted.
 */
export function activeFilterCount(filters: DiscoverFilters): number {
  return (
    Number(filters.exam !== null) +
    Number(filters.matchSchedule) +
    Number(filters.timezone !== 'any') +
    filters.education.length +
    Number(filters.country !== 'all')
  );
}

type MatchReason = { kind: 'check' | 'time'; text: string };

export type MatchFactor = {
  key: 'exam' | 'availability' | 'subjects' | 'weakAreas' | 'profession' | 'timezone';
  detail: string;
};

export type Candidate = {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  tone: AvatarTone;
  profession: string;
  specialty: string;
  city: string;
  countryLabel: string;
  country: Exclude<CountryFilter, 'all'>;
  gmtOffset: number;
  localTime: string;
  match: number;
  isOnline: boolean;
  sessions: number;
  attendance: { attended: number; booked: number };
  replyTime: string;
  education: EducationLevel;
  languages: readonly Language[];
  languageLabels: string;
  memberSince: string;
  /** Joined order, newest last: drives "Newest members". */
  joined: number;
  exam: MyExamId;
  examDate: string;
  about: string;
  subjects: readonly string[];
  weakAreas: readonly string[];
  reasons: readonly MatchReason[];
  factors: readonly MatchFactor[];
  /** The candidate's exam days (ISO) from onboarding; drawn on the profile calendar. */
  examDays: readonly string[];
};

export function gmtLabel(offset: number): string {
  if (offset === 0) return 'GMT+0';
  return offset > 0 ? `GMT+${offset}` : `GMT${offset}`;
}

const EXAM_WEEK = ['2027-09-13', '2027-09-14', '2027-09-15', '2027-09-16', '2027-09-17'];

function factors(overrides: Partial<Record<MatchFactor['key'], string>>): MatchFactor[] {
  const base: Record<MatchFactor['key'], string> = {
    exam: 'Same: Final FRCA',
    availability: '~11 h overlap a week',
    subjects: '4 subjects in common',
    weakAreas: 'Strong in Physics, your weak area',
    profession: 'Medical doctor, same profession',
    timezone: 'Same (GMT+0)',
  };
  return (Object.keys(base) as MatchFactor['key'][]).map((key) => ({
    key,
    detail: overrides[key] ?? base[key],
  }));
}

const SUBJECTS = [
  'Physics & clinical measurement',
  'Physiology',
  'Pharmacology',
  'Clinical anaesthesia',
  'Intensive care medicine',
] as const;

type CandidateSeed = Pick<
  Candidate,
  'id' | 'name' | 'initials' | 'tone' | 'city' | 'match' | 'reasons'
> &
  Partial<Candidate>;

function candidate(seed: CandidateSeed): Candidate {
  const firstName = seed.name.split(' ')[0] ?? seed.name;
  return {
    firstName,
    profession: 'Medical doctor',
    specialty: 'Anaesthetics',
    countryLabel: 'UK',
    country: 'GB',
    gmtOffset: 0,
    localTime: '16:45',
    isOnline: false,
    sessions: 12,
    attendance: { attended: 11, booked: 12 },
    replyTime: '< 1 h',
    education: 'postgraduate',
    languages: ['en'],
    languageLabels: 'English',
    memberSince: 'March 2026',
    joined: 0,
    exam: 'final-frca',
    examDate: 'Sep 2027',
    about: `Medical doctor in ${seed.city} sitting the Final FRCA in September 2027. I like structured practice with a timer and talking it through afterwards.`,
    subjects: SUBJECTS,
    weakAreas: ['Intensive care medicine'],
    factors: factors({}),
    examDays: EXAM_WEEK,
    ...seed,
  };
}

export const CANDIDATES: readonly Candidate[] = [
  candidate({
    id: 'ifeoma',
    name: 'Ifeoma Nwosu',
    initials: 'IN',
    tone: 'green',
    city: 'Birmingham',
    match: 93,
    isOnline: true,
    sessions: 24,
    attendance: { attended: 23, booked: 24 },
    languages: ['en', 'ig'],
    languageLabels: 'English, Igbo',
    joined: 3,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Strong in Physics, your weak area' },
      { kind: 'time', text: 'Tue & Thu evenings · Sat mornings' },
    ],
  }),
  candidate({
    id: 'tom',
    name: 'Tom Walker',
    initials: 'TW',
    tone: 'brand',
    city: 'Bristol',
    match: 90,
    isOnline: true,
    sessions: 9,
    joined: 6,
    subjects: ['Pharmacology', 'Physiology', 'Clinical anaesthesia'],
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Same subject: Pharmacology' },
      { kind: 'time', text: 'Sat & Sun mornings' },
    ],
    factors: factors({ subjects: '3 subjects in common', weakAreas: 'Same weak area: ICM' }),
  }),
  candidate({
    id: 'hannah',
    name: 'Hannah Lewis',
    initials: 'HL',
    tone: 'rose',
    city: 'Glasgow',
    match: 87,
    sessions: 15,
    joined: 2,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Same profession' },
      { kind: 'time', text: 'Mon & Thu evenings' },
    ],
  }),
  candidate({
    id: 'aisha',
    name: 'Aisha Rahman',
    initials: 'AR',
    tone: 'amber',
    city: 'Cardiff',
    match: 85,
    sessions: 7,
    joined: 7,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Not weak in Paediatric anaesthesia' },
      { kind: 'time', text: 'Mon & Wed evenings' },
    ],
  }),
  candidate({
    id: 'james',
    name: 'James Mitchell',
    initials: 'JM',
    tone: 'blue',
    city: 'Newcastle',
    match: 84,
    sessions: 24,
    joined: 1,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: '24 sessions completed' },
      { kind: 'time', text: 'Tue evenings · Sun afternoons' },
    ],
  }),
  candidate({
    id: 'oluwaseun',
    name: 'Oluwaseun Bello',
    initials: 'OB',
    tone: 'green',
    city: 'Lagos',
    countryLabel: 'Nigeria',
    country: 'NG',
    gmtOffset: 1,
    localTime: '17:45',
    match: 82,
    sessions: 5,
    joined: 8,
    languages: ['en', 'yo'],
    languageLabels: 'English, Yoruba',
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: '1 hour ahead of you' },
      { kind: 'time', text: 'Weekday evenings' },
    ],
    factors: factors({ timezone: '1 hour ahead (GMT+1)' }),
  }),
  candidate({
    id: 'mei',
    name: 'Mei Chen',
    initials: 'MC',
    tone: 'blue',
    city: 'London',
    match: 80,
    sessions: 3,
    joined: 9,
    subjects: ['Physics & clinical measurement', 'Physiology'],
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Same subject: Physics & clinical measurement' },
      { kind: 'time', text: 'Wed evenings · Sat afternoons' },
    ],
  }),
  candidate({
    id: 'niamh',
    name: 'Niamh Keane',
    initials: 'NK',
    tone: 'rose',
    city: 'Dublin',
    countryLabel: 'Ireland',
    country: 'IE',
    match: 78,
    sessions: 11,
    education: 'doctorate',
    joined: 4,
    reasons: [
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'check', text: 'Physics & clinical measurement in common' },
      { kind: 'time', text: 'Sun mornings' },
    ],
  }),
  candidate({
    id: 'priya',
    name: 'Priya Sharma',
    initials: 'PS',
    tone: 'amber',
    city: 'Leicester',
    match: 76,
    sessions: 2,
    joined: 10,
    exam: 'primary-frca',
    reasons: [
      { kind: 'check', text: 'Same exam: Primary FRCA' },
      { kind: 'check', text: 'Same profession' },
      { kind: 'time', text: 'Weekday mornings' },
    ],
    factors: factors({ exam: 'Same: Primary FRCA' }),
  }),
];

export function findCandidate(id: string): Candidate | undefined {
  return CANDIDATES.find((entry) => entry.id === id);
}

function matchesQuery(entry: Candidate, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [entry.name, entry.city, ...entry.subjects].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

function passesFilters(entry: Candidate, filters: DiscoverFilters): boolean {
  if (filters.exam === null || entry.exam !== filters.exam) return false;
  if (filters.timezone === 'same' && entry.gmtOffset !== 0) return false;
  if (filters.timezone === 'near' && Math.abs(entry.gmtOffset) > 2) return false;
  if (filters.education.length > 0 && !filters.education.includes(entry.education)) return false;
  if (!entry.languages.includes(filters.language)) return false;
  if (filters.onlyMyCountry && entry.country !== HOME_COUNTRY) return false;
  if (filters.country !== 'all' && entry.country !== filters.country) return false;
  return true;
}

const SORTERS: Record<SortOption, (a: Candidate, b: Candidate) => number> = {
  best: (a, b) => b.match - a.match,
  online: (a, b) => Number(b.isOnline) - Number(a.isOnline) || b.match - a.match,
  sessions: (a, b) => b.sessions - a.sessions,
  newest: (a, b) => b.joined - a.joined,
};

/** Discover's list: same exam only, then the filters and search, in the chosen order. */
export function discoverCandidates(
  pool: readonly Candidate[],
  filters: DiscoverFilters,
  query: string,
  sort: SortOption,
): Candidate[] {
  return pool
    .filter((entry) => passesFilters(entry, filters) && matchesQuery(entry, query))
    .sort(SORTERS[sort]);
}

export type PartnerStatus =
  | { kind: 'next'; label: string }
  | { kind: 'proposed'; label: string }
  | { kind: 'last'; label: string }
  | { kind: 'new' };

export type Partner = {
  id: string;
  name: string;
  firstName: string;
  profession: string;
  initials: string;
  tone: AvatarTone;
  city: string;
  since: string;
  sessions: number;
  status: PartnerStatus;
  /** Profile shown by View profile. */
  profileId: string;
};

export const SAMPLE_PARTNERS: readonly Partner[] = [
  {
    id: 'chidi',
    name: 'Chidi Okafor',
    firstName: 'Chidi',
    profession: 'Medical doctor',
    initials: 'CO',
    tone: 'green',
    city: 'Leeds',
    since: 'Sep 2026',
    sessions: 7,
    status: { kind: 'next', label: 'Tue 1 Dec · 19:00' },
    profileId: 'chidi',
  },
  {
    id: 'sarah',
    name: 'Sarah Kelly',
    firstName: 'Sarah',
    profession: 'Medical doctor',
    initials: 'SK',
    tone: 'rose',
    city: 'Manchester',
    since: 'Sep 2026',
    sessions: 6,
    status: { kind: 'next', label: 'Today · 19:00' },
    profileId: 'sarah',
  },
  {
    id: 'rahul',
    name: 'Rahul Patel',
    firstName: 'Rahul',
    profession: 'Medical doctor',
    initials: 'RP',
    tone: 'blue',
    city: 'Edinburgh',
    since: 'Oct 2026',
    sessions: 4,
    status: { kind: 'proposed', label: 'Sat 28 Nov · 10:00' },
    profileId: 'rahul',
  },
  {
    id: 'ben',
    name: 'Ben Turner',
    firstName: 'Ben',
    profession: 'Medical doctor',
    initials: 'BT',
    tone: 'amber',
    city: 'London',
    since: 'Oct 2026',
    sessions: 2,
    status: { kind: 'last', label: 'Wed 4 Nov' },
    profileId: 'ben',
  },
];

export type PartnerRequest = {
  id: string;
  name: string;
  firstName: string;
  profession: string;
  initials: string;
  tone: AvatarTone;
  city: string;
  gmtOffset: number;
  match: number;
  sentAgo: string;
  message: string;
};

export const SAMPLE_REQUESTS: readonly PartnerRequest[] = [
  {
    id: 'grace',
    name: 'Grace Eze',
    firstName: 'Grace',
    profession: 'Medical doctor',
    initials: 'GE',
    tone: 'rose',
    city: 'Nottingham',
    gmtOffset: 0,
    match: 88,
    sentAgo: '2 h ago',
    message:
      'Hi Daniel, we’re both sitting the Final FRCA in September. Want to practise Pharmacology together?',
  },
  {
    id: 'kwame',
    name: 'Kwame Asante',
    firstName: 'Kwame',
    profession: 'Medical doctor',
    initials: 'KA',
    tone: 'green',
    city: 'Accra',
    gmtOffset: 0,
    match: 81,
    sentAgo: 'Yesterday',
    message: 'Hello! Looking for evening practice partners.',
  },
];

/**
 * Profiles behind My partners and Requests (View profile). Built from the same shape as
 * Discover's candidates so one profile popup serves both.
 */
const CONNECTED_PROFILES: readonly Candidate[] = [
  ...SAMPLE_PARTNERS.map((entry, index) =>
    candidate({
      id: entry.profileId,
      name: entry.name,
      initials: entry.initials,
      tone: entry.tone,
      city: entry.city,
      match: [91, 88, 86, 79][index] ?? 80,
      isOnline: entry.id === 'sarah',
      sessions: 24,
      attendance: { attended: 23, booked: 24 },
      memberSince: 'March 2026',
      reasons: [],
    }),
  ),
  ...SAMPLE_REQUESTS.map((entry) =>
    candidate({
      id: entry.id,
      name: entry.name,
      initials: entry.initials,
      tone: entry.tone,
      city: entry.city,
      countryLabel: entry.id === 'kwame' ? 'Ghana' : 'UK',
      match: entry.match,
      reasons: [],
    }),
  ),
];

export function findProfile(id: string): Candidate | undefined {
  return findCandidate(id) ?? CONNECTED_PROFILES.find((entry) => entry.id === id);
}

export function partnerFromRequest(request: PartnerRequest): Partner {
  return {
    id: request.id,
    name: request.name,
    firstName: request.firstName,
    profession: request.profession,
    initials: request.initials,
    tone: request.tone,
    city: request.city,
    since: 'today',
    sessions: 0,
    status: { kind: 'new' },
    profileId: request.id,
  };
}

/** Fake reference for the "couldn’t load" state; support asks for it. */
export const SAMPLE_ERROR_REFERENCE = '4PZ8-13';

export function parsePreview(value: string | string[] | undefined): PartnersPreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PARTNERS_PREVIEWS as readonly string[]).includes(raw ?? '')
    ? (raw as PartnersPreview)
    : 'default';
}

export function parseTab(value: string | string[] | undefined): PartnersTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PARTNERS_TABS as readonly string[]).includes(raw ?? '')
    ? (raw as PartnersTab)
    : 'discover';
}
