import { ApiError } from '@/services/http/api-error';

import { activityBuckets } from '@/features/matching-management/lib/activity-range';
import { STATUS_LABELS, settingsErrors } from '@/features/matching-management/lib/rules';
import {
  FACTOR_KEYS,
  PERIODS,
  REQUESTS_PAGE_SIZE,
  type CandidateOption,
  type CheckPerson,
  type CheckResult,
  type FactorKey,
  type MatchingActivity,
  type MatchingApi,
  type MatchingSettings,
  type ActivityQuery,
  type CategorisedExam,
  type MatchKind,
  type Rating,
  type RelatedExamPair,
  type SharedExam,
  type RequestLogQuery,
  type RequestLogRow,
  type RequestStatus,
  type SettingsResponse,
  type UserMatching,
  type Visibility,
} from '@/features/matching-management/api/contract';
import { EXAMS, MANY_EXAMS } from '@tests/fixtures/matching-management/mock-matching-exams';

/**
 * Test-only matching API. Data lives in
 * memory for the page load and follows the backend's rules: weights add up to
 * 100, ratings in order, the minimum below Good, and the same scoring.
 */
const LATENCY_MS = 300;
const ADMIN = { id: 'adm_1', name: 'Daniel Ubani' };
const DAY_MS = 86_400_000;
const NOW = Date.parse('2026-12-12T12:00:00.000Z');

export const DEFAULT_SETTINGS: MatchingSettings = {
  weights: {
    exam: 25,
    availability: 25,
    subjects: 20,
    weakAreas: 20,
    timezone: 10,
  },
  ratings: { excellent: 85, veryGood: 75, good: 60 },
  minimumScore: 40,
  nearTimezoneHours: 2,
  sortOptions: ['best', 'online', 'sessions', 'newest'],
  pageSize: 6,
  onlineWindowMinutes: 5,
  requestExpiryDays: 7,
  noteMaxLength: 300,
  weeklyRequestLimit: 5,
  limitResetDay: 'monday',
  reaskCooldownDays: 30,
};

type MockCandidate = CheckPerson & {
  examMonth: string;
  /** Who they are, shown in the candidate search. Not a matching factor. */
  profession: string;
  gmtOffset: number;
  country: string;
  subjects: string[];
  weakAreas: string[];
  examDays: string[];
  blocked: string[];
};

const PHYSICS = 'Physics and clinical measurement';

function person(
  seed: Pick<MockCandidate, 'id' | 'name' | 'email'> & Partial<MockCandidate>,
): MockCandidate {
  return {
    status: 'active',
    exams: [EXAMS.finalFrca],
    visibility: 'same-exam',
    onboardingFinished: true,
    examMonth: '2027-09',
    profession: 'Medical doctor',
    gmtOffset: 0,
    country: 'United Kingdom',
    subjects: [PHYSICS, 'Physiology', 'Pharmacology'],
    weakAreas: ['Pharmacology'],
    examDays: ['2027-01-12:evening', '2027-01-14:evening', '2027-01-16:morning'],
    blocked: [],
    ...seed,
  };
}

/** Prepares for 37 exams, Primary FRCA among them: a related exam for Final FRCA candidates. */
export const MANY_EXAMS_CANDIDATE_ID = 'usr_oluwaseun';

const CANDIDATES: MockCandidate[] = [
  person({
    id: 'usr_chiamaka',
    name: 'Chiamaka Eze',
    email: 'chiamaka.eze@gmail.com',
    gmtOffset: 1,
    country: 'Nigeria',
    profession: 'Nurse or midwife',
    exams: [EXAMS.nmcCbt, EXAMS.ielts],
    subjects: ['Adult nursing', 'Numeracy'],
    weakAreas: ['Numeracy'],
  }),
  person({
    id: 'usr_sarah',
    name: 'Sarah Okafor',
    email: 'sarah.okafor@outlook.com',
    weakAreas: [PHYSICS],
  }),
  person({
    id: 'usr_chidi',
    name: 'Chidi Nwosu',
    email: 'chidi.nwosu@gmail.com',
    gmtOffset: 1,
    country: 'Nigeria',
    subjects: [PHYSICS, 'Clinical anaesthesia'],
    weakAreas: ['Clinical anaesthesia'],
  }),
  person({
    id: 'usr_rahul',
    name: 'Rahul Mehta',
    email: 'rahul.mehta@nhs.net',
    // Shares three exams with Emily Watson, whose primary exam is his second.
    exams: [EXAMS.finalFrca, EXAMS.primaryFrca, EXAMS.plab1],
    examMonth: '2027-03',
    gmtOffset: 0,
    examDays: ['2027-01-13:morning'],
  }),
  person({
    id: 'usr_grace',
    name: 'Grace Adeyemi',
    email: 'grace.adeyemi@yahoo.com',
    visibility: 'invite-only',
    gmtOffset: 1,
    country: 'Nigeria',
  }),
  person({
    id: 'usr_ben',
    name: 'Benjamin Carter',
    email: 'ben.carter@nhs.net',
    status: 'suspended',
  }),
  person({
    id: 'usr_amara',
    name: 'Amara Obi',
    email: 'amara.obi@gmail.com',
    onboardingFinished: false,
    exams: [EXAMS.primaryFrca],
  }),
  person({
    id: 'usr_kwame',
    name: 'Kwame Mensah',
    email: 'kwame.mensah@gmail.com',
    gmtOffset: 0,
    country: 'Ghana',
    exams: [EXAMS.plab1],
    profession: 'Pharmacist',
    subjects: ['Pharmacology'],
    weakAreas: [],
  }),
  person({
    id: 'usr_fatima',
    name: 'Fatima Bello',
    email: 'fatima.bello@gmail.com',
    exams: [EXAMS.plab1],
    gmtOffset: 1,
    country: 'Nigeria',
    blocked: ['usr_kwame'],
  }),
  person({
    id: MANY_EXAMS_CANDIDATE_ID,
    name: 'Oluwaseun Adebayo',
    email: 'oluwaseun.adebayo@gmail.com',
    visibility: 'everyone',
    gmtOffset: 1,
    country: 'Nigeria',
    exams: [...MANY_EXAMS],
    examMonth: '2027-09',
  }),
  person({
    id: 'usr_emily',
    name: 'Emily Watson',
    email: 'emily.watson@nhs.net',
    exams: [EXAMS.primaryFrca, EXAMS.finalFrca, EXAMS.plab1],
    examMonth: '2027-05',
  }),
];

function fail(
  status: number,
  code: string,
  message: string,
  details?: Array<{ field: string; issue: string }>,
): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', fieldErrors: details ?? [] });
}

const share = (mine: readonly string[], theirs: readonly string[]) =>
  mine.filter((item) => theirs.includes(item));

const plain = ({ id, name }: CategorisedExam) => ({ id, name });

/** Like the backend: each shared exam marks whose primary exam (first in the list) it is. */
const sharedWithPrimary = (a: MockCandidate, b: MockCandidate): SharedExam[] =>
  sharedExamsOf(a, b).map((exam) => ({
    ...plain(exam),
    primaryFor: [
      ...(a.exams[0]?.id === exam.id ? (['first'] as const) : []),
      ...(b.exams[0]?.id === exam.id ? (['second'] as const) : []),
    ],
  }));

const sharedExamsOf = (a: MockCandidate, b: MockCandidate) =>
  a.exams.filter((exam) => b.exams.some((other) => other.id === exam.id));

/** Like the backend: at most 50 related pairs in a check. */
const RELATED_PAIRS_LIMIT = 50;

/** Pairs of different exams in the same category, leaving out exams they share exactly. */
function relatedExamsOf(a: MockCandidate, b: MockCandidate): RelatedExamPair[] {
  const shared = new Set(sharedExamsOf(a, b).map((exam) => exam.id));
  return relatedPairs(a, b, shared).slice(0, RELATED_PAIRS_LIMIT);
}

function relatedPairs(
  a: MockCandidate,
  b: MockCandidate,
  shared: ReadonlySet<string>,
): RelatedExamPair[] {
  return a.exams.flatMap((mine) => {
    const category = mine.category;
    if (!category || shared.has(mine.id)) return [];
    return b.exams
      .filter(
        (theirs) => theirs.category === category && theirs.id !== mine.id && !shared.has(theirs.id),
      )
      .map((theirs) => ({ first: plain(mine), second: plain(theirs), category }));
  });
}

type Pairing = { kind: MatchKind; first: CategorisedExam; second: CategorisedExam };

/**
 * The same exam always beats a related one. Of the shared exams, the first candidate's
 * primary exam (their onboarding exam, first in the list) counts when they share it.
 */
function bestPairing(a: MockCandidate, b: MockCandidate): Pairing | null {
  const exact = sharedExamsOf(a, b)[0];
  if (exact) return { kind: 'exact', first: exact, second: exact };
  const related = relatedExamsOf(a, b)[0];
  if (!related) return null;
  const find = (exams: readonly CategorisedExam[], id: string) =>
    exams.find((exam) => exam.id === id) ?? { ...related.first, category: related.category };
  return {
    kind: 'category',
    first: find(a.exams, related.first.id),
    second: find(b.exams, related.second.id),
  };
}

/**
 * Like the backend: the primary exam shared scores more than another shared exam, each extra
 * shared exam adds 5 (at most 100), and a related exam scores least.
 */
const EXAM_SCORES = {
  primary: { sameMonth: 100, otherMonth: 90 },
  other: { sameMonth: 90, otherMonth: 80 },
  category: { sameMonth: 50, otherMonth: 35 },
  extraShared: 5,
  max: 100,
} as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-09" as "Sep 2027", like the backend. */
function monthLabel(month: string): string {
  const [year, number] = month.split('-');
  return `${MONTHS[Number(number) - 1] ?? ''} ${year ?? ''}`.trim();
}

function examFactor(
  pairing: Pairing | null,
  month: string | null,
  { isPrimary, sharedCount }: { isPrimary: boolean; sharedCount: number },
) {
  const sameMonth = month !== null;
  if (!pairing) return { score: 0, detail: 'No exam or related exam in common' };
  if (pairing.kind === 'category') {
    const score = sameMonth ? EXAM_SCORES.category.sameMonth : EXAM_SCORES.category.otherMonth;
    const related = `${pairing.second.name} (${pairing.second.category ?? ''})`;
    return {
      score,
      detail: month
        ? `Related exam and month: ${related}, ${monthLabel(month)}`
        : `Related exam: ${related}`,
    };
  }
  const scores = isPrimary ? EXAM_SCORES.primary : EXAM_SCORES.other;
  const extra = Math.max(0, sharedCount - 1);
  const score = Math.min(
    (sameMonth ? scores.sameMonth : scores.otherMonth) + extra * EXAM_SCORES.extraShared,
    EXAM_SCORES.max,
  );
  const name = pairing.first.name;
  const first = month ? `Same exam and month: ${name}, ${monthLabel(month)}` : `Same exam: ${name}`;
  const more = extra > 0 ? `, and ${extra} more shared exam${extra === 1 ? '' : 's'}` : '';
  return { score, detail: `${first}${more}` };
}

function factorScores(
  a: MockCandidate,
  b: MockCandidate,
): Record<FactorKey, { score: number; detail: string }> {
  const sameMonth = a.examMonth === b.examMonth;
  const days = share(a.examDays, b.examDays);
  const subjects = share(a.subjects, b.subjects);
  const covered = a.weakAreas.filter(
    (area) => b.subjects.includes(area) && !b.weakAreas.includes(area),
  );
  const hours = Math.abs(a.gmtOffset - b.gmtOffset);
  return {
    exam: examFactor(bestPairing(a, b), sameMonth ? a.examMonth : null, {
      isPrimary: sharedExamsOf(a, b)[0]?.id === a.exams[0]?.id,
      sharedCount: sharedExamsOf(a, b).length,
    }),
    availability: {
      score: Math.round((days.length / Math.max(a.examDays.length, 1)) * 100),
      detail: days.length
        ? `${days.length} study ${days.length === 1 ? 'day' : 'days'} in common`
        : 'No study days in common',
    },
    subjects: {
      score: Math.round((subjects.length / Math.max(a.subjects.length, 1)) * 100),
      detail: `${subjects.length} ${subjects.length === 1 ? 'subject' : 'subjects'} in common`,
    },
    weakAreas: {
      score: a.weakAreas.length ? Math.round((covered.length / a.weakAreas.length) * 100) : 50,
      detail: covered[0] ? `Strong in ${covered[0]}, a weak area` : 'No weak areas covered',
    },
    timezone: {
      score: hours === 0 ? 100 : hours <= 1 ? 85 : hours <= 2 ? 70 : hours <= 4 ? 40 : 10,
      detail: hours === 0 ? 'Same timezone' : `${hours} ${hours === 1 ? 'hour' : 'hours'} apart`,
    },
  };
}

function ratingOf(percent: number, settings: MatchingSettings): Rating {
  if (percent >= settings.ratings.excellent) return 'excellent';
  if (percent >= settings.ratings.veryGood) return 'veryGood';
  if (percent >= settings.ratings.good) return 'good';
  return 'fair';
}

function verdict(viewer: MockCandidate, other: MockCandidate, kind: MatchKind | null) {
  const reasons: string[] = [];
  for (const who of [viewer, other]) {
    const first = who.name.split(' ')[0];
    if (!who.onboardingFinished) reasons.push(`${first}’s onboarding isn’t finished`);
    if (who.status !== 'active') reasons.push(`${first}’s account is ${who.status}`);
  }
  if (other.visibility === 'invite-only')
    reasons.push(`${other.name.split(' ')[0]} chose invite only`);
  if (!kind) reasons.push('No exam or related exam in common');
  // Related exams only show people who chose to be visible to everyone.
  if (kind === 'category' && other.visibility === 'same-exam') {
    reasons.push('Only shown to their own exam (related exam, not shared)');
  }
  if (viewer.blocked.includes(other.id) || other.blocked.includes(viewer.id)) {
    reasons.push('One of them blocked the other');
  }
  // The score never hides anyone in Discover: the minimum only limits recommendations.
  return { visible: reasons.length === 0, reasons };
}

const pick = (candidate: MockCandidate): CheckPerson => ({
  id: candidate.id,
  name: candidate.name,
  email: candidate.email,
  status: candidate.status,
  exams: candidate.exams.map((exam) => ({ ...exam })),
  visibility: candidate.visibility,
  onboardingFinished: candidate.onboardingFinished,
});

/** Deterministic numbers: the same period always shows the same activity. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

function buildActivity(query: ActivityQuery): MatchingActivity {
  const { period } = query;
  const range = activityBuckets(query, new Date(NOW));
  const isHourly = range.bucket === 'hour';
  const days = Math.max((range.to.getTime() - range.from.getTime()) / DAY_MS, 1 / 24);
  const random = seeded(PERIODS.indexOf(period) + 7 + (query.from ?? '').length);
  const daily = range.starts.map((start, index) => {
    const sent = isHourly ? Math.round(random() * 3) : 8 + Math.round(random() * 14 + index * 0.08);
    return {
      date: isHourly ? start.toISOString() : start.toISOString().slice(0, 10),
      sent,
      accepted: Math.round(sent * (0.45 + random() * 0.2)),
    };
  });
  const sent = daily.reduce((sum, day) => sum + day.sent, 0);
  const accepted = daily.reduce((sum, day) => sum + day.accepted, 0);
  const pending = Math.round(sent * 0.12);
  const expired = Math.round(sent * 0.08);
  const withdrawn = Math.round(sent * 0.04);
  const declined = Math.max(sent - accepted - pending - expired - withdrawn, 0);
  const bandShares: Record<Rating, [number, number]> = {
    excellent: [0.28, 0.78],
    veryGood: [0.34, 0.62],
    good: [0.26, 0.44],
    fair: [0.12, 0.21],
  };
  return {
    period,
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    bucket: range.bucket,
    totals: {
      sent,
      accepted,
      declined,
      expired,
      withdrawn,
      pending,
      acceptanceRate: accepted / Math.max(accepted + declined + expired, 1),
      medianReplyHours: 5.5,
      newConnections: accepted,
      removedConnections: Math.round(accepted * 0.06),
      limitReached: Math.round(days * 1.4),
      blocks: Math.round(days * 0.3),
      reports: Math.round(days * 0.15),
    },
    funnel: [
      { key: 'discover', label: 'Opened Discover', users: Math.round(sent * 3.1) },
      { key: 'profile', label: 'Viewed a profile', users: Math.round(sent * 1.9) },
      { key: 'request', label: 'Sent a request', users: Math.round(sent * 0.82) },
      { key: 'accepted', label: 'Got a partner', users: Math.round(accepted * 0.9) },
    ],
    daily,
    scoreBands: (Object.keys(bandShares) as Rating[]).map((band) => {
      const bandSent = Math.round(sent * bandShares[band][0]);
      const bandAccepted = Math.round(bandSent * bandShares[band][1]);
      return {
        band,
        sent: bandSent,
        accepted: bandAccepted,
        rate: bandSent ? bandAccepted / bandSent : 0,
      };
    }),
    exams: [
      { examId: 'final-frca', name: 'Final FRCA', candidates: 412, withoutMatches: 9 },
      { examId: 'plab-1', name: 'PLAB 1', candidates: 386, withoutMatches: 21 },
      { examId: 'nmc-cbt', name: 'NMC CBT', candidates: 254, withoutMatches: 14 },
      { examId: 'ielts-academic', name: 'IELTS Academic', candidates: 198, withoutMatches: 6 },
      { examId: 'primary-frca', name: 'Primary FRCA', candidates: 143, withoutMatches: 17 },
      { examId: 'mrcp-part-1', name: 'MRCP Part 1', candidates: 61, withoutMatches: 23 },
      { examId: 'osce-nursing', name: 'NMC OSCE', candidates: 18, withoutMatches: 11 },
    ],
  };
}

const LOG_NAMES = [
  'Sarah Okafor',
  'Chidi Nwosu',
  'Rahul Mehta',
  'Grace Adeyemi',
  'Kwame Mensah',
  'Fatima Bello',
  'Emily Watson',
  'Chiamaka Eze',
  'Oluwaseun Adebayo',
  'Priya Sharma',
  'Thomas Wright',
  'Ngozi Okonkwo',
];
const LOG_STATUSES: RequestStatus[] = [
  'accepted',
  'accepted',
  'pending',
  'declined',
  'accepted',
  'expired',
  'withdrawn',
  'pending',
];
const LOG_EXAMS = [EXAMS.finalFrca, EXAMS.plab1, EXAMS.nmcCbt, EXAMS.primaryFrca, EXAMS.ielts];

function buildLog(): RequestLogRow[] {
  const random = seeded(42);
  return Array.from({ length: 46 }, (_, index) => {
    const senderIndex = index % LOG_NAMES.length;
    const recipientIndex = (index * 5 + 3) % LOG_NAMES.length;
    const recipient =
      recipientIndex === senderIndex ? (recipientIndex + 1) % LOG_NAMES.length : recipientIndex;
    const status = LOG_STATUSES[index % LOG_STATUSES.length] ?? 'pending';
    const exam = LOG_EXAMS[index % LOG_EXAMS.length] ?? EXAMS.finalFrca;
    const created = NOW - index * 0.37 * DAY_MS - random() * 3_600_000;
    const responded =
      status === 'pending' || status === 'expired'
        ? null
        : created + (2 + random() * 20) * 3_600_000;
    return {
      id: `req_${String(index + 1).padStart(3, '0')}`,
      sender: { id: `usr_${senderIndex}`, name: LOG_NAMES[senderIndex] ?? '' },
      recipient: { id: `usr_${recipient}`, name: LOG_NAMES[recipient] ?? '' },
      examId: exam.id,
      examName: exam.name,
      matchPercent: 48 + Math.round(random() * 47),
      status,
      createdAt: new Date(created).toISOString(),
      respondedAt: responded ? new Date(responded).toISOString() : null,
      expiresAt: new Date(created + 7 * DAY_MS).toISOString(),
      hasNote: index % 3 !== 0,
    };
  });
}

function filterLog(rows: RequestLogRow[], query: Omit<RequestLogQuery, 'page'>): RequestLogRow[] {
  const term = query.search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (!query.status || row.status === query.status) &&
      (!query.examId || row.examId === query.examId) &&
      (!term || `${row.sender.name} ${row.recipient.name}`.toLowerCase().includes(term)),
  );
}

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

function nextMonday(): string {
  const date = new Date(NOW);
  const offset = (8 - date.getUTCDay()) % 7 || 7;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + offset),
  ).toISOString();
}

export function createMockMatchingApi({ latencyMs = LATENCY_MS } = {}): MatchingApi {
  let settings: MatchingSettings = structuredClone(DEFAULT_SETTINGS);
  let updatedAt: string | null = null;
  const log = buildLog();
  const wait = <T>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), latencyMs));

  const response = (): SettingsResponse => ({
    settings,
    defaults: DEFAULT_SETTINGS,
    updatedAt,
    updatedBy: updatedAt ? ADMIN : null,
  });

  const find = (id: string) =>
    CANDIDATES.find((candidate) => candidate.id === id) ??
    fail(404, 'NOT_FOUND', 'User not found.');

  return {
    getSettings: () => wait(response()),

    saveSettings: async (next) => {
      await wait(null);
      const errors = settingsErrors(next);
      if (Object.keys(errors).length > 0) {
        const details = Object.keys(errors).map((field) => ({
          field,
          issue:
            field === 'weights'
              ? 'sum'
              : field === 'ratings'
                ? 'order'
                : field === 'minimumScore'
                  ? 'below_good'
                  : field === 'sortOptions'
                    ? 'must_include_best'
                    : 'range',
        }));
        fail(400, 'VALIDATION_FAILED', 'Some settings are not valid.', details);
      }
      settings = structuredClone(next);
      updatedAt = new Date().toISOString();
      return structuredClone(response());
    },

    check: async ({ firstUserId, secondUserId, settings: draft }) => {
      await wait(null);
      const rules = draft ?? settings;
      const first = find(firstUserId);
      const second = find(secondUserId);
      const sharedExams = sharedWithPrimary(first, second);
      const pairing = bestPairing(first, second);
      const kind = pairing?.kind ?? null;
      const scores = factorScores(first, second);
      const factors = FACTOR_KEYS.map((key) => {
        const weight = rules.weights[key];
        const { score, detail } = scores[key];
        return { key, weight, score, contribution: Math.round(weight * score) / 100, detail };
      });
      const percent = kind
        ? Math.min(99, Math.round(factors.reduce((sum, item) => sum + item.contribution, 0)))
        : 0;
      const result: CheckResult = {
        first: pick(first),
        second: pick(second),
        sharedExams,
        sharedCount: sharedExams.length,
        examId: pairing?.first.id ?? null,
        secondExamId: pairing?.second.id ?? null,
        matchKind: kind,
        relatedExams: relatedExamsOf(first, second),
        percent,
        rating: ratingOf(percent, rules),
        factors,
        firstSeesSecond: verdict(first, second, kind),
        secondSeesFirst: verdict(second, first, kind),
      };
      return result;
    },

    getActivity: (query) => wait(buildActivity(query)),

    listRequests: (query) => {
      const rows = filterLog(log, query);
      const start = (query.page - 1) * REQUESTS_PAGE_SIZE;
      return wait({
        items: rows.slice(start, start + REQUESTS_PAGE_SIZE),
        total: rows.length,
        page: query.page,
        pageSize: REQUESTS_PAGE_SIZE,
      });
    },

    exportRequests: (query) => {
      const header = [
        'Sender',
        'Recipient',
        'Exam',
        'Match',
        'Status',
        'Sent',
        'Answered',
        'Expires',
        'Has note',
      ];
      const rows = filterLog(log, query).map((row) => [
        row.sender.name,
        row.recipient.name,
        row.examName,
        `${row.matchPercent}%`,
        STATUS_LABELS[row.status],
        row.createdAt,
        row.respondedAt ?? '',
        row.expiresAt,
        row.hasNote ? 'Yes' : 'No',
      ]);
      return wait([header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n'));
    },

    getUserMatching: (id) => {
      const data: UserMatching = {
        visibility: {
          visibility: 'same-exam' satisfies Visibility,
          showProfession: true,
          showEducationLevel: true,
          showExamDate: false,
        },
        exams: (id === MANY_EXAMS_CANDIDATE_ID ? MANY_EXAMS : [EXAMS.ielts, EXAMS.nmcCbt]).map(
          plain,
        ),
        allowance: { used: 3, limit: settings.weeklyRequestLimit, resetsAt: nextMonday() },
        partners: [
          { id: 'usr_ngozi', name: 'Ngozi Okonkwo', since: '2026-11-02T09:30:00.000Z' },
          { id: 'usr_priya', name: 'Priya Sharma', since: '2026-11-19T18:10:00.000Z' },
        ],
        requests: log.slice(0, 6).map((row, index) => ({
          id: row.id,
          direction: index % 2 === 0 ? 'sent' : 'received',
          otherUser: index % 2 === 0 ? row.recipient : row.sender,
          status: row.status,
          matchPercent: row.matchPercent,
          createdAt: row.createdAt,
        })),
        blocks: { made: 1, received: 0 },
        reports: { made: 0, received: 0 },
      };
      return id === 'usr_empty'
        ? wait({
            ...data,
            visibility: null,
            exams: [],
            partners: [],
            requests: [],
            allowance: { ...data.allowance, used: 0 },
          })
        : wait(data);
    },

    searchCandidates: (term) => {
      const needle = term.trim().toLowerCase();
      const options: CandidateOption[] = CANDIDATES.filter((candidate) =>
        `${candidate.name} ${candidate.email}`.toLowerCase().includes(needle),
      ).map((candidate) => ({
        id: candidate.id,
        name: candidate.name,
        initials: candidate.name
          .split(' ')
          .map((part) => part[0])
          .join('')
          .slice(0, 2),
        photoUrl: null,
        maskedEmail: `${candidate.email[0]}•••@${candidate.email.split('@')[1]?.[0] ?? ''}•••`,
        profession: candidate.profession,
        country: candidate.country,
      }));
      return wait(options);
    },
  };
}
