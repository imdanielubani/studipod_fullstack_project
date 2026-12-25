/**
 * Find partners (studipod-backend `GET/POST /partners…`, Swagger tag "Find partners").
 * Names are full names; fields a candidate chose to hide arrive empty or null.
 */

/** What the match score compares. Matching is by exam: profession is never a factor. */
export const FACTOR_KEYS = ['exam', 'availability', 'subjects', 'weakAreas', 'timezone'] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];

export const SORT_OPTIONS = ['best', 'online', 'sessions', 'newest'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const TIMEZONE_RANGES = ['any', 'near', 'same'] as const;
export type TimezoneRange = (typeof TIMEZONE_RANGES)[number];

export const RATINGS = ['excellent', 'veryGood', 'good', 'fair'] as const;
export type Rating = (typeof RATINGS)[number];

export const RELATIONS = ['none', 'requested', 'received', 'connected'] as const;
/** How the signed-in candidate and this person are linked. */
export type Relation = (typeof RELATIONS)[number];

/** Where a block was made; Settings › Blocked users says it back. */
export const BLOCK_SOURCES = ['partners', 'discover', 'profile', 'messages', 'requests'] as const;
export type BlockSource = (typeof BLOCK_SOURCES)[number];

export const REPORT_REASONS = [
  'offensive',
  'harassment',
  'no-show',
  'fake',
  'spam',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type CodeOption = { code: string; label: string };
/** A Language or Country choice with how many candidates have it. */
export type FacetOption = CodeOption & { count: number };

/** The Language and Country choices for one exam (people passing the other filters). */
export type DiscoverFacets = { languages: FacetOption[]; countries: FacetOption[] };

/**
 * The rules set on the admin dashboard (Matching › Configuration) that the page follows.
 * There are no starting filters: Discover always opens with nothing filtered.
 */
export type PartnersRules = {
  pageSize: number;
  sortOptions: SortOption[];
  /** "± N hours" for the near timezone range. */
  nearTimezoneHours: number;
  noteMaxLength: number;
  requestExpiryDays: number;
};

/** Connection requests and invitations allowed this week. `limit` null: unlimited (the plan). */
export type Allowance = { limit: number | null; used: number; resetsAt: string };

/** This week's requests are used up (never on a plan without a limit). */
export function isAllowanceUsedUp(allowance: Allowance | undefined): boolean {
  return allowance !== undefined && allowance.limit !== null && allowance.used >= allowance.limit;
}

export type PartnersOverview = {
  emailVerified: boolean;
  /** ISO 3166 alpha-2; empty when the candidate has none. */
  homeCountry: string;
  /** Without a timezone or exam days, the timezone filter and "Match my schedule" do nothing. */
  viewer: { hasTimezone: boolean; hasSchedule: boolean };
  myExams: { id: string; name: string }[];
  options: {
    languages: CodeOption[];
    countries: CodeOption[];
  };
  rules: PartnersRules;
  allowance: Allowance;
  counts: { partners: number; received: number };
};

export type Reason = { kind: 'check' | 'time'; text: string };

/**
 * How someone matched: on the same exam as the viewer (`exact`), or on another exam in the
 * same Exam directory category (`category`, a related exam). Exact matches always come first.
 * Someone shows as a related match only when they chose "Everyone on StudiPod".
 */
export const MATCH_KINDS = ['exact', 'category'] as const;
export type MatchKind = (typeof MATCH_KINDS)[number];

/**
 * Someone's online status as you may see it, worded like Messages ("Online", "Last seen …",
 * "Offline"). `presenceVisible` false: they or you hide it, so nothing is shown, not even
 * "Offline". Older APIs leave the last two out: hidden, with no time.
 */
export type PresenceFields = {
  isOnline: boolean;
  /** ISO time they were last seen, only while offline; null when unknown or hidden. */
  lastSeenAt: string | null;
  presenceVisible: boolean;
};

/** One exam you both prepare for; `primary` marks your primary (onboarding) exam. */
export type SharedExam = { id: string; name: string; primary: boolean };

export type CandidateCard = PresenceFields & {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  photoUrl: string | null;
  profession: string;
  city: string;
  countryCode: string;
  countryLabel: string;
  /** Hours from GMT right now; null when they gave no timezone. */
  gmtOffset: number | null;
  /** Their local time, "HH:mm"; empty without a timezone. */
  localTime: string;
  match: number;
  rating: Rating;
  sessions: number;
  joinedAt: string;
  /**
   * The viewer's own exam the match is on, the one a request names: the chosen one, or under
   * "All my exams" their primary exam when shared, else the best shared one. Requests send
   * it as `examId`.
   */
  examId: string;
  /** That exam's name; empty from an older API (look it up in My exams instead). */
  examName: string;
  /** Same exam, or a related one (same category). `exact` from an older API. */
  matchKind: MatchKind;
  /** Their exam they matched on: the same as `examId` for an exact match. */
  theirExamId: string;
  theirExamName: string;
  /** The category of their exam ("Anaesthetics"); null when it has none. */
  categoryName: string | null;
  /**
   * Every exam you both prepare for, your primary first; empty for a related match. Older
   * APIs leave it out: then only `examName` is known.
   */
  sharedExams: SharedExam[];
  sharedCount: number;
  /**
   * The exam line first ("Also preparing for Final FRCA and Primary FRCA", "… and 2 more",
   * or "Preparing for a related exam…").
   */
  reasons: Reason[];
  relation: Relation;
};

export type MatchFactor = { key: FactorKey; score: number; detail: string };

export const DAY_SLOTS = ['morning', 'afternoon', 'evening'] as const;
export type DaySlot = (typeof DAY_SLOTS)[number];

/** One study time as the person saved it in Availability: their date and their clock. */
export type StudyTime = { date: string; slot: DaySlot; start: string; end: string };

/**
 * A study time with the real moments it starts and ends (ISO), to show in your own time
 * zone; both null when they gave no time zone (then their date and times are shown as they are).
 */
export type TimeWindow = StudyTime & { startsAt: string | null; endsAt: string | null };

/** A time to study together: `bothFree` when the other person is free then too. */
export type SuggestedTime = TimeWindow & { bothFree: boolean };

/**
 * "I'm available to study" on a profile: their study times still ahead, soonest first.
 * `visible` false when they keep them private (Settings › Privacy): no times at all.
 */
export type Availability = {
  visible: boolean;
  /** Their IANA time zone; null when hidden or not given. */
  timezone: string | null;
  windows: TimeWindow[];
};

/** The Connect popup's "Suggest times": your own study times still ahead, both free first. */
export type SuggestableTimes = { timezone: string | null; items: SuggestedTime[] };

/** Most times a request may suggest. */
export const MAX_SUGGESTED_TIMES = 3;

/** One exam someone prepares for. */
export type PersonExam = {
  id: string;
  name: string;
  /** "Sep 2027", or null when they hide their exam date or haven't picked a month. */
  date: string | null;
  /** You prepare for it too. */
  shared: boolean;
  /** Not yours, but in the same category as one of yours. False from an older API. */
  related: boolean;
};

export type CandidateProfile = CandidateCard & {
  specialty: string;
  educationLevel: string | null;
  /** Language names. */
  languages: string[];
  memberSince: string;
  /** Their exam the match is on. `date` is "Sep 2027", or null when they hide it. */
  exam: { id: string; name: string; date: string | null };
  /**
   * A partner's exams, all of them, their main one first (`shared` marks yours, `related`
   * ones in the same category as yours); anyone else's only the shared and related ones.
   * Empty from an older API.
   */
  exams: PersonExam[];
  about: string | null;
  subjects: string[];
  weakAreas: string[];
  factors: MatchFactor[];
  /** Their study dates (ISO), from an older API; `availability` has the times. */
  examDays: string[];
  /** When they can study, as their privacy choice allows. */
  availability: Availability;
  attendance: { attended: number; booked: number } | null;
  replyTime: string | null;
  connectedSince: string | null;
  sessionsTogether: number;
  /** The pending request between the two of you, either way. */
  requestId: string | null;
  /** You can write to them: partners, or they take message requests (one message first). */
  canMessage: boolean;
};

export type RequestPerson = Pick<
  CandidateCard,
  | 'id'
  | 'name'
  | 'firstName'
  | 'initials'
  | 'photoUrl'
  | 'profession'
  | 'city'
  | 'gmtOffset'
  | 'match'
> &
  PresenceFields;

export type ReceivedRequest = {
  id: string;
  createdAt: string;
  expiresAt: string;
  note: string | null;
  candidate: RequestPerson;
  /** Up to 3 times the sender suggested, still ahead; empty from an older API or for none. */
  suggestedTimes: SuggestedTime[];
};

export type SentRequest = {
  id: string;
  createdAt: string;
  expiresAt: string;
  candidate: RequestPerson;
  /** The times you suggested, still ahead. */
  suggestedTimes: SuggestedTime[];
};

export type PartnerRequests = { received: ReceivedRequest[]; sent: SentRequest[] };

export type Partner = PresenceFields & {
  /** The other candidate's user id. */
  id: string;
  name: string;
  firstName: string;
  initials: string;
  photoUrl: string | null;
  profession: string;
  city: string;
  /** The exam you connected on (else their main one). */
  examName: string | null;
  /** Every exam they prepare for, their main one first; empty from an older API. */
  exams: PersonExam[];
  since: string;
  sessions: number;
};

export type BlockedUser = {
  userId: string;
  name: string;
  initials: string;
  photoUrl: string | null;
  blockedAt: string;
  source: BlockSource;
};

export type DiscoverQuery = {
  /** One of My exams, or null for "All my exams". */
  examId: string | null;
  matchSchedule: boolean;
  timezone: TimezoneRange;
  /** Language code, or null for any. */
  language: string | null;
  /** Country code (the candidate's own for "My country"), or null for every country. */
  country: string | null;
  q: string;
  sort: SortOption;
  offset: number;
  limit: number;
  /**
   * Suggestions (Home's Recommended partners): people at or above the minimum score from
   * Matching › Configuration come first and the best of the rest fill the page; people who
   * sent you a request are left out (they wait in Requests); exact matches come before related
   * ones at each level. Discover leaves it out and lists everyone who shares an exam, then
   * people on related exams, whatever their score. Partners never appear either way.
   */
  recommended?: boolean;
};

export type DiscoverPage = {
  total: number;
  items: CandidateCard[];
  /** Null from an API that doesn't send them: the overview's options are used instead. */
  facets: DiscoverFacets | null;
};

export type NewRequest = {
  recipientId: string;
  examId: string;
  note?: string;
  /** Up to 3 of your own study times, as `suggestableTimes` lists them. */
  suggestedTimes?: StudyTime[];
};

export type NewReport = {
  userId: string;
  reason: ReportReason;
  details?: string;
  alsoBlock: boolean;
};

export const PARTNERS_ERROR_CODES = {
  unavailable: 'PARTNERS_UNAVAILABLE',
  emailNotVerified: 'EMAIL_NOT_VERIFIED',
  limitReached: 'REQUEST_LIMIT_REACHED',
  alreadyConnected: 'ALREADY_CONNECTED',
  alreadyRequested: 'ALREADY_REQUESTED',
  cooldown: 'REQUEST_COOLDOWN',
  notFound: 'PARTNER_NOT_FOUND',
  requestNotFound: 'REQUEST_NOT_FOUND',
  requestNotPending: 'REQUEST_NOT_PENDING',
} as const;

export interface PartnersApi {
  overview(): Promise<PartnersOverview>;
  discover(query: DiscoverQuery): Promise<DiscoverPage>;
  profile(id: string): Promise<CandidateProfile>;
  /** Your own study times to suggest to this person (the Connect popup). */
  suggestableTimes(id: string): Promise<SuggestableTimes>;
  sendRequest(input: NewRequest): Promise<SentRequest>;
  listRequests(): Promise<PartnerRequests>;
  acceptRequest(id: string): Promise<Partner>;
  declineRequest(id: string): Promise<void>;
  withdrawRequest(id: string): Promise<void>;
  listPartners(): Promise<Partner[]>;
  removePartner(userId: string): Promise<void>;
  listBlocks(): Promise<BlockedUser[]>;
  block(userId: string, source: BlockSource): Promise<void>;
  unblock(userId: string): Promise<void>;
  report(input: NewReport): Promise<void>;
}
