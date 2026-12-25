import { activityBuckets } from '@/features/matching-management/lib/activity-range';
import { ApiError } from '@/services/http/api-error';

import { settingsErrors } from '@/features/booking-management/lib/format';
import {
  MAX_RESTRICTION_DAYS,
  type ActivityQuery,
  type AdminDispute,
  type AdminPerson,
  type AdminSession,
  type AdminSessionDetail,
  type BookingSettings,
  type BookingsApi,
  type BookingSummary,
  type CancelReason,
  type ReliabilityRow,
  type Restriction,
  type SessionKind,
  type SessionListQuery,
  type SessionPhase,
  type SessionStatus,
  type SettingsResponse,
  type TimelineEntry,
  type Visibility,
} from '@/features/booking-management/api/contract';
import {
  feedbackFor,
  feedbackTotals,
} from '@tests/fixtures/booking-management/mock-session-feedback';

/**
 * Test-only bookings API. Data lives in memory for
 * the page load and follows the backend's rules: strikes are late cancellations and
 * no-shows that weren't cleared, administrators cancel without a strike, and the
 * candidate's cancellation message never appears.
 */
const LATENCY_MS = 300;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** "Now" for the sample data: Saturday 12 December 2026, 12:00 UTC. */
const NOW = Date.parse('2026-12-12T12:00:00.000Z');
const ADMIN = { id: 'adm_1', fullName: 'Daniel Ubani' };

export const DEFAULT_SETTINGS: BookingSettings = {
  requestExpiryDays: 7,
  sessionLengths: [30, 45, 60, 90],
  customLength: { enabled: true, min: 5, max: 180 },
  maxPeople: { private: 10, group: 50, open: 50 },
  visibility: { private: true, group: true, open: true },
  lateCancellationHours: 2,
  joinOpensMinutes: 10,
  noShowAfterMinutes: 10,
  practiseNowExpirySeconds: 120,
  weeklyBookingLimit: 10,
  reliability: { windowDays: 30, flagAfterStrikes: 3, restrictionDays: 14 },
};

const person = (id: string, fullName: string, email: string): AdminPerson => ({
  id,
  fullName,
  email,
  avatarUrl: null,
});

export const MOCK_CANDIDATES = {
  sarah: person('usr_sarah', 'Sarah Okafor', 'sarah.okafor@outlook.com'),
  chidi: person('usr_chidi', 'Chidi Nwosu', 'chidi.nwosu@gmail.com'),
  rahul: person('usr_rahul', 'Rahul Mehta', 'rahul.mehta@nhs.net'),
  grace: person('usr_grace', 'Grace Adeyemi', 'grace.adeyemi@yahoo.com'),
  ben: person('usr_ben', 'Benjamin Carter', 'ben.carter@nhs.net'),
  amara: person('usr_amara', 'Amara Obi', 'amara.obi@gmail.com'),
  kwame: person('usr_kwame', 'Kwame Mensah', 'kwame.mensah@gmail.com'),
  fatima: person('usr_fatima', 'Fatima Bello', 'fatima.bello@gmail.com'),
  emily: person('usr_emily', 'Emily Watson', 'emily.watson@nhs.net'),
  // Same id as Chiamaka Eze in the users mock, so her profile opens from here.
  chiamaka: person(
    '0193a1b2-c3d4-7e5f-8a9b-00002f81c0aa',
    'Chiamaka Eze',
    'chiamaka.eze@gmail.com',
  ),
} as const;
type Key = keyof typeof MOCK_CANDIDATES;

const EXAMS = {
  finalFrca: { id: 'final-frca', name: 'Final FRCA' },
  primaryFrca: { id: 'primary-frca', name: 'Primary FRCA' },
  plab1: { id: 'plab-1', name: 'PLAB 1' },
};
type ExamKey = keyof typeof EXAMS;

/** A sample session, written compactly: hours from now, length and outcome. */
type Seed = {
  title: string;
  subject: string;
  exam: ExamKey;
  organiser: Key;
  invitees: Key[];
  /** Start, in hours from now (negative = past). */
  at: number;
  minutes: number;
  status: SessionStatus;
  kind?: SessionKind;
  visibility?: Visibility;
  /** Invitees who haven't answered or declined (default: all accepted unless proposed). */
  pending?: boolean;
  newTime?: { at: number; by: Key };
  cancel?: { by: Key; reason: Exclude<CancelReason, 'admin'>; late?: boolean };
  noShow?: { who: Key; by: Key };
};

const SEEDS: Seed[] = [
  {
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    exam: 'finalFrca',
    organiser: 'sarah',
    invitees: ['chidi'],
    at: -0.25,
    minutes: 60,
    status: 'confirmed',
  },
  {
    title: 'Physiology viva drill',
    subject: 'Physiology',
    exam: 'primaryFrca',
    organiser: 'rahul',
    invitees: ['grace', 'amara'],
    at: -0.5,
    minutes: 90,
    status: 'confirmed',
    visibility: 'group',
  },
  {
    title: 'Quick SBA round',
    subject: 'Clinical anaesthesia',
    exam: 'finalFrca',
    organiser: 'ben',
    invitees: ['emily'],
    at: -0.1,
    minutes: 30,
    status: 'confirmed',
    kind: 'instant',
  },
  {
    title: 'Clinical anaesthesia',
    subject: 'Clinical anaesthesia',
    exam: 'finalFrca',
    organiser: 'chidi',
    invitees: ['sarah'],
    at: 7,
    minutes: 60,
    status: 'confirmed',
  },
  {
    title: 'Data interpretation',
    subject: 'Data interpretation',
    exam: 'plab1',
    organiser: 'kwame',
    invitees: ['fatima'],
    at: 26,
    minutes: 45,
    status: 'confirmed',
    newTime: { at: 50, by: 'fatima' },
  },
  {
    title: 'Equipment and monitoring',
    subject: 'Physics and equipment',
    exam: 'primaryFrca',
    organiser: 'grace',
    invitees: ['rahul'],
    at: 52,
    minutes: 60,
    status: 'confirmed',
  },
  {
    title: 'Open revision evening',
    subject: 'Pharmacology',
    exam: 'finalFrca',
    organiser: 'emily',
    invitees: ['ben', 'sarah', 'chidi', 'amara'],
    at: 76,
    minutes: 90,
    status: 'confirmed',
    visibility: 'open',
  },
  {
    title: 'Ethics stations',
    subject: 'Ethics and law',
    exam: 'plab1',
    organiser: 'fatima',
    invitees: ['chiamaka'],
    at: 100,
    minutes: 60,
    status: 'confirmed',
  },
  {
    title: 'Obstetric anaesthesia',
    subject: 'Obstetrics',
    exam: 'finalFrca',
    organiser: 'amara',
    invitees: ['ben'],
    at: 130,
    minutes: 60,
    status: 'confirmed',
  },
  {
    title: 'Paediatrics cases',
    subject: 'Paediatrics',
    exam: 'finalFrca',
    organiser: 'sarah',
    invitees: ['emily'],
    at: 150,
    minutes: 45,
    status: 'confirmed',
  },
  {
    title: 'Statistics refresher',
    subject: 'Statistics',
    exam: 'primaryFrca',
    organiser: 'chiamaka',
    invitees: ['grace'],
    at: 30,
    minutes: 60,
    status: 'proposed',
    pending: true,
  },
  {
    title: 'Respiratory physiology',
    subject: 'Physiology',
    exam: 'primaryFrca',
    organiser: 'amara',
    invitees: ['rahul'],
    at: 44,
    minutes: 60,
    status: 'proposed',
    pending: true,
  },
  {
    title: 'Prescribing practice',
    subject: 'Prescribing',
    exam: 'plab1',
    organiser: 'kwame',
    invitees: ['chiamaka', 'fatima'],
    at: 70,
    minutes: 90,
    status: 'proposed',
    pending: true,
    visibility: 'group',
  },
  {
    title: 'Neuroanaesthesia',
    subject: 'Neuroanaesthesia',
    exam: 'finalFrca',
    organiser: 'ben',
    invitees: ['chidi'],
    at: 96,
    minutes: 60,
    status: 'proposed',
    pending: true,
  },
  {
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    exam: 'finalFrca',
    organiser: 'sarah',
    invitees: ['chidi'],
    at: -24,
    minutes: 60,
    status: 'completed',
  },
  {
    title: 'Cardiac physiology',
    subject: 'Physiology',
    exam: 'primaryFrca',
    organiser: 'grace',
    invitees: ['amara'],
    at: -30,
    minutes: 45,
    status: 'completed',
  },
  {
    title: 'Mock OSCE',
    subject: 'Clinical skills',
    exam: 'plab1',
    organiser: 'fatima',
    invitees: ['kwame'],
    at: -46,
    minutes: 60,
    status: 'noShow',
    noShow: { who: 'kwame', by: 'fatima' },
  },
  {
    title: 'Regional blocks',
    subject: 'Regional anaesthesia',
    exam: 'finalFrca',
    organiser: 'ben',
    invitees: ['emily'],
    at: -52,
    minutes: 60,
    status: 'cancelled',
    cancel: { by: 'ben', reason: 'work', late: true },
  },
  {
    title: 'Airway management',
    subject: 'Airway',
    exam: 'finalFrca',
    organiser: 'chidi',
    invitees: ['ben'],
    at: -70,
    minutes: 60,
    status: 'noShow',
    noShow: { who: 'ben', by: 'chidi' },
  },
  {
    title: 'Renal physiology',
    subject: 'Physiology',
    exam: 'primaryFrca',
    organiser: 'rahul',
    invitees: ['chiamaka'],
    at: -76,
    minutes: 60,
    status: 'declined',
    pending: true,
  },
  {
    title: 'Endocrine cases',
    subject: 'Endocrinology',
    exam: 'plab1',
    organiser: 'chiamaka',
    invitees: ['kwame'],
    at: -96,
    minutes: 45,
    status: 'cancelled',
    cancel: { by: 'kwame', reason: 'unwell', late: true },
  },
  {
    title: 'Pain management',
    subject: 'Pain',
    exam: 'finalFrca',
    organiser: 'emily',
    invitees: ['amara'],
    at: -100,
    minutes: 60,
    status: 'completed',
  },
  {
    title: 'Practise now',
    subject: 'Pharmacology',
    exam: 'finalFrca',
    organiser: 'sarah',
    invitees: ['ben'],
    at: -120,
    minutes: 30,
    status: 'expired',
    kind: 'instant',
    pending: true,
  },
  {
    title: 'Critical care',
    subject: 'Intensive care',
    exam: 'finalFrca',
    organiser: 'amara',
    invitees: ['ben'],
    at: -144,
    minutes: 90,
    status: 'noShow',
    noShow: { who: 'ben', by: 'amara' },
  },
  {
    title: 'Infection control',
    subject: 'Microbiology',
    exam: 'plab1',
    organiser: 'kwame',
    invitees: ['fatima'],
    at: -150,
    minutes: 60,
    status: 'cancelled',
    cancel: { by: 'kwame', reason: 'cameUp' },
  },
  {
    title: 'Anatomy for blocks',
    subject: 'Anatomy',
    exam: 'primaryFrca',
    organiser: 'grace',
    invitees: ['chiamaka'],
    at: -170,
    minutes: 60,
    status: 'completed',
  },
  {
    title: 'Day surgery',
    subject: 'Day surgery',
    exam: 'finalFrca',
    organiser: 'ben',
    invitees: ['sarah'],
    at: -200,
    minutes: 45,
    status: 'cancelled',
    cancel: { by: 'ben', reason: 'other', late: true },
  },
  {
    title: 'Paediatric physiology',
    subject: 'Paediatrics',
    exam: 'primaryFrca',
    organiser: 'rahul',
    invitees: ['amara'],
    at: -230,
    minutes: 60,
    status: 'completed',
  },
  {
    title: 'Clinical scenarios',
    subject: 'Clinical skills',
    exam: 'plab1',
    organiser: 'chiamaka',
    invitees: ['fatima'],
    at: -260,
    minutes: 60,
    status: 'completed',
  },
  {
    title: 'Vascular surgery',
    subject: 'Vascular',
    exam: 'finalFrca',
    organiser: 'emily',
    invitees: ['chidi'],
    at: -300,
    minutes: 60,
    status: 'completed',
  },
  {
    title: 'Pharmacokinetics',
    subject: 'Pharmacology',
    exam: 'primaryFrca',
    organiser: 'amara',
    invitees: ['grace'],
    at: -330,
    minutes: 45,
    status: 'expired',
    pending: true,
  },
  {
    title: 'Trauma cases',
    subject: 'Trauma',
    exam: 'finalFrca',
    organiser: 'sarah',
    invitees: ['emily'],
    at: -360,
    minutes: 60,
    status: 'completed',
  },
];

type MockSession = AdminSessionDetail;

const at = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();

function phaseOf(status: SessionStatus, startsAt: string, endsAt: string): SessionPhase {
  if (status !== 'confirmed') return status === 'proposed' ? 'upcoming' : 'past';
  if (Date.parse(endsAt) <= NOW) return 'past';
  return Date.parse(startsAt) <= NOW ? 'inProgress' : 'upcoming';
}

const step = (
  kind: TimelineEntry['kind'],
  when: string,
  who: AdminPerson | null,
  note: string | null = null,
): TimelineEntry => ({
  kind,
  at: when,
  actor: who
    ? { type: 'candidate', id: who.id, fullName: who.fullName }
    : { type: 'system', id: null, fullName: null },
  note,
});

function build(seed: Seed, index: number): MockSession {
  const organiser = MOCK_CANDIDATES[seed.organiser];
  const invitees = seed.invitees.map((key) => MOCK_CANDIDATES[key]);
  const startsAt = at(seed.at);
  const endsAt = at(seed.at + seed.minutes / 60);
  const createdAt = at(seed.at - (seed.kind === 'instant' ? 0.05 : 48 + (index % 5) * 6));
  const isPending = seed.pending ?? seed.status === 'proposed';
  const noShowWho = seed.noShow ? MOCK_CANDIDATES[seed.noShow.who] : null;
  const noShowBy = seed.noShow ? MOCK_CANDIDATES[seed.noShow.by] : null;
  const noShowAt = seed.noShow ? at(seed.at + 0.25) : null;
  const firstAnswer = invitees[0] ?? organiser;

  const participants = [organiser, ...invitees].map((candidate, position) => ({
    ...candidate,
    role: position === 0 ? ('organiser' as const) : ('invitee' as const),
    response:
      position === 0
        ? ('accepted' as const)
        : seed.status === 'declined'
          ? ('declined' as const)
          : isPending
            ? ('pending' as const)
            : ('accepted' as const),
    noShowAt: noShowWho?.id === candidate.id ? noShowAt : null,
    noShowMarkedBy: noShowWho?.id === candidate.id ? noShowBy : null,
    noShowReversedAt: null,
  }));

  const timeline: TimelineEntry[] = [step('proposed', createdAt, organiser)];
  if (!isPending && seed.status !== 'declined') {
    timeline.push(
      step('confirmed', at(seed.at - (seed.kind === 'instant' ? 0.04 : 40)), firstAnswer),
    );
  }
  const reschedules: AdminSessionDetail['reschedules'] = [];
  if (seed.newTime) {
    const by = MOCK_CANDIDATES[seed.newTime.by];
    timeline.push(step('newTimeProposed', at(-3), by));
    reschedules.push({
      fromStartsAt: startsAt,
      toStartsAt: at(seed.newTime.at),
      proposedBy: by,
      at: at(-3),
      outcome: 'pending',
    });
  }
  if (seed.status === 'declined') timeline.push(step('declined', at(seed.at - 30), firstAnswer));
  if (seed.status === 'expired')
    timeline.push(
      step('expired', seed.kind === 'instant' ? at(seed.at - 0.02) : at(seed.at - 1), null),
    );
  if (seed.cancel) {
    timeline.push(
      step('cancelled', at(seed.at - (seed.cancel.late ? 1 : 20)), MOCK_CANDIDATES[seed.cancel.by]),
    );
  }
  if (seed.noShow && noShowBy && noShowAt) timeline.push(step('noShow', noShowAt, noShowBy));
  if (seed.status === 'completed') timeline.push(step('completed', endsAt, null));

  return {
    id: `ses_${String(index + 1).padStart(3, '0')}`,
    title: seed.title,
    subject: seed.subject,
    exam: EXAMS[seed.exam],
    kind: seed.kind ?? 'booked',
    visibility: seed.visibility ?? 'private',
    status: seed.status,
    phase: phaseOf(seed.status, startsAt, endsAt),
    startsAt,
    endsAt,
    minutes: seed.minutes,
    createdAt,
    expiresAt:
      seed.status === 'proposed'
        ? seed.kind === 'instant'
          ? at(seed.at + 0.03)
          : new Date(
              Math.min(Date.parse(createdAt) + 7 * DAY_MS, Date.parse(startsAt)),
            ).toISOString()
        : null,
    organiser,
    participants,
    pendingTime: seed.newTime
      ? {
          startsAt: at(seed.newTime.at),
          endsAt: at(seed.newTime.at + seed.minutes / 60),
          proposedBy: MOCK_CANDIDATES[seed.newTime.by],
        }
      : null,
    cancellation: seed.cancel
      ? {
          by: MOCK_CANDIDATES[seed.cancel.by],
          byAdmin: null,
          reason: seed.cancel.reason,
          isLate: seed.cancel.late ?? false,
          at: at(seed.at - (seed.cancel.late ? 1 : 20)),
          lateCleared: false,
        }
      : null,
    timeline,
    reschedules,
    dispute: null,
    feedback: [],
  };
}

const summaryOf = ({
  timeline,
  reschedules,
  dispute,
  feedback,
  ...session
}: MockSession): AdminSession => {
  void timeline;
  void reschedules;
  void dispute;
  void feedback;
  return session;
};

function fail(
  status: number,
  code: string,
  message: string,
  details?: Array<{ field: string; issue: string }>,
): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', fieldErrors: details ?? [] });
}

function inTab(session: MockSession, tab: SessionListQuery['tab']): boolean {
  switch (tab) {
    case 'upcoming':
      return session.status === 'confirmed' && session.phase === 'upcoming';
    case 'requests':
      return session.status === 'proposed' || session.pendingTime !== null;
    case 'inProgress':
      return session.status === 'confirmed' && session.phase === 'inProgress';
    case 'history':
      return session.status !== 'proposed' && session.phase === 'past';
  }
}

function matches(session: MockSession, query: SessionListQuery): boolean {
  const { filters } = query;
  if (!inTab(session, query.tab)) return false;
  if (filters.status && session.status !== filters.status) return false;
  if (filters.visibility && session.visibility !== filters.visibility) return false;
  if (filters.kind && session.kind !== filters.kind) return false;
  if (filters.examId && session.exam.id !== filters.examId) return false;
  if (filters.subject && !session.subject.toLowerCase().includes(filters.subject.toLowerCase())) {
    return false;
  }
  if (filters.minutes && session.minutes !== filters.minutes) return false;
  const day = session.startsAt.slice(0, 10);
  if (filters.from && day < filters.from) return false;
  if (filters.to && day > filters.to) return false;
  const term = query.search.trim().toLowerCase();
  if (term) {
    const people = [session.organiser, ...session.participants];
    if (!people.some((p) => `${p.fullName} ${p.email}`.toLowerCase().includes(term))) return false;
  }
  return true;
}

/** Late cancellations and no-shows against a candidate that weren't cleared. */
function strikesOf(sessions: MockSession[], userId: string, windowDays: number) {
  const since = NOW - windowDays * DAY_MS;
  let late = 0;
  let noShows = 0;
  let last: number | null = null;
  for (const session of sessions) {
    const when = Date.parse(session.startsAt);
    if (when < since) continue;
    const c = session.cancellation;
    if (c?.by?.id === userId && c.isLate && !c.lateCleared) {
      late += 1;
      last = Math.max(last ?? 0, Date.parse(c.at));
    }
    const p = session.participants.find((item) => item.id === userId);
    if (p?.noShowAt && !p.noShowReversedAt) {
      noShows += 1;
      last = Math.max(last ?? 0, Date.parse(p.noShowAt));
    }
  }
  return {
    late,
    noShows,
    strikes: late + noShows,
    last: last ? new Date(last).toISOString() : null,
  };
}

function summarise(sessions: MockSession[], query: ActivityQuery): BookingSummary {
  const { bucket, from, to, starts } = activityBuckets(query, new Date(NOW));
  const stepMs = bucket === 'hour' ? HOUR_MS : DAY_MS;
  const inRange = sessions.filter((s) => {
    const when = Date.parse(s.startsAt);
    return when >= from.getTime() && when < to.getTime();
  });
  const count = (status: SessionStatus) => inRange.filter((s) => s.status === status).length;
  const completed = count('completed');
  const cancelled = count('cancelled');
  const noShows = count('noShow');
  const held = completed + cancelled + noShows;
  const today = Date.parse(`${new Date(NOW).toISOString().slice(0, 10)}T00:00:00.000Z`);
  return {
    range: { from: from.toISOString(), to: to.toISOString(), bucket },
    totals: {
      scheduledToday: sessions.filter(
        (s) =>
          ['confirmed', 'completed', 'noShow'].includes(s.status) &&
          Date.parse(s.startsAt) >= today &&
          Date.parse(s.startsAt) < today + DAY_MS,
      ).length,
      inProgress: sessions.filter((s) => s.status === 'confirmed' && s.phase === 'inProgress')
        .length,
      completed,
      cancelled,
      noShows,
      lateCancellations: inRange.filter((s) => s.cancellation?.isLate).length,
      cancelRate: held ? cancelled / held : 0,
      noShowRate: held ? noShows / held : 0,
    },
    series: starts.map((start) => {
      const bucketSessions = inRange.filter((s) => {
        const when = Date.parse(s.startsAt);
        return when >= start.getTime() && when < start.getTime() + stepMs;
      });
      const of = (status: SessionStatus) =>
        bucketSessions.filter((s) => s.status === status).length;
      return {
        at: start.toISOString(),
        completed: of('completed'),
        cancelled: of('cancelled'),
        noShows: of('noShow'),
      };
    }),
  };
}

export function createMockBookingsApi({ latencyMs = LATENCY_MS } = {}): BookingsApi {
  const sessions: MockSession[] = SEEDS.map(build).map((session) => ({
    ...session,
    feedback: feedbackFor(session),
  }));
  let settings: BookingSettings = structuredClone(DEFAULT_SETTINGS);
  let updatedAt: string | null = null;
  const restrictions = new Map<string, Restriction>([
    [
      MOCK_CANDIDATES.ben.id,
      { until: at(24 * 9), note: 'Three no-shows in two weeks.', by: ADMIN },
    ],
  ]);
  const disputes: AdminDispute[] = [];

  // Kwame disputes his no-show; an earlier dispute from Benjamin was kept.
  const addDispute = (
    sessionIndex: number,
    candidate: Key,
    message: string,
    resolved?: boolean,
  ) => {
    const session = sessions[sessionIndex];
    const marked = session?.participants.find((p) => p.id === MOCK_CANDIDATES[candidate].id);
    if (!session || !marked?.noShowAt) return;
    const dispute: AdminDispute = {
      id: `dsp_${String(disputes.length + 1).padStart(3, '0')}`,
      session: { id: session.id, title: session.title, startsAt: session.startsAt },
      candidate: MOCK_CANDIDATES[candidate],
      markedBy: marked.noShowMarkedBy,
      createdAt: new Date(Date.parse(marked.noShowAt) + 3 * HOUR_MS).toISOString(),
      status: resolved ? 'upheld' : 'open',
      message,
      resolvedAt: resolved
        ? new Date(Date.parse(marked.noShowAt) + 20 * HOUR_MS).toISOString()
        : null,
      resolvedBy: resolved ? ADMIN : null,
      note: resolved ? 'The room log shows nobody joined from this account.' : null,
    };
    disputes.push(dispute);
    session.dispute = dispute;
    session.timeline.push(step('disputed', dispute.createdAt, MOCK_CANDIDATES[candidate]));
  };
  addDispute(
    16,
    'kwame',
    'I joined on time but the room never loaded for me. I waited 15 minutes.',
  );
  addDispute(18, 'ben', 'My train was delayed and I messaged Chidi before the start.');
  addDispute(23, 'ben', 'I was in theatre and could not leave.', true);

  const wait = <T>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), latencyMs));

  const find = (id: string) =>
    sessions.find((session) => session.id === id) ?? fail(404, 'NOT_FOUND', 'Session not found.');

  const adminStep = (kind: TimelineEntry['kind'], note: string): TimelineEntry => ({
    kind,
    at: new Date(NOW).toISOString(),
    actor: { type: 'admin', id: ADMIN.id, fullName: ADMIN.fullName },
    note,
  });

  const requireNote = (note: string) => {
    if (!note.trim())
      fail(400, 'VALIDATION_FAILED', 'Add a note.', [{ field: 'note', issue: 'required' }]);
  };

  const settingsResponse = (): SettingsResponse => ({
    settings,
    defaults: DEFAULT_SETTINGS,
    updatedAt,
    updatedBy: updatedAt ? ADMIN : null,
  });

  const candidates = Object.values(MOCK_CANDIDATES);

  return {
    getSummary: (query) => wait(summarise(sessions, query)),

    listSessions: (query) => {
      const found = sessions
        .filter((session) => matches(session, query))
        .sort((a, b) =>
          query.tab === 'history'
            ? Date.parse(b.startsAt) - Date.parse(a.startsAt)
            : Date.parse(a.startsAt) - Date.parse(b.startsAt),
        );
      const pageSize = 20;
      const start = (query.page - 1) * pageSize;
      return wait({
        items: found.slice(start, start + pageSize).map(summaryOf),
        page: query.page,
        pageSize,
        total: found.length,
      });
    },

    getSession: async (id) => wait(find(id)),

    cancelSession: async (id, note) => {
      await wait(null);
      requireNote(note);
      const session = find(id);
      if (
        session.status !== 'proposed' &&
        !(session.status === 'confirmed' && session.phase !== 'past')
      ) {
        fail(409, 'INVALID_STATE', 'This session can’t be cancelled any more.');
      }
      session.status = 'cancelled';
      session.phase = 'past';
      session.pendingTime = null;
      session.cancellation = {
        by: null,
        byAdmin: ADMIN,
        reason: 'admin',
        isLate: false,
        at: new Date(NOW).toISOString(),
        lateCleared: false,
      };
      session.timeline.push(adminStep('cancelled', note.trim()));
      return wait(session);
    },

    reverseNoShow: async (id, userId, note) => {
      await wait(null);
      requireNote(note);
      const session = find(id);
      const participant = session.participants.find((p) => p.id === userId);
      if (!participant?.noShowAt || participant.noShowReversedAt) {
        fail(409, 'INVALID_STATE', 'There is no no-show to reverse.');
      }
      participant.noShowReversedAt = new Date(NOW).toISOString();
      session.timeline.push(adminStep('noShowReversed', note.trim()));
      return wait(session);
    },

    clearLateCancellation: async (id, userId, note) => {
      await wait(null);
      requireNote(note);
      const session = find(id);
      const c = session.cancellation;
      if (!c?.isLate || c.lateCleared || c.by?.id !== userId) {
        fail(409, 'INVALID_STATE', 'There is no late cancellation to clear.');
      }
      c.lateCleared = true;
      session.timeline.push(adminStep('lateCancellationCleared', note.trim()));
      return wait(session);
    },

    listDisputes: (query) => {
      const found = disputes
        .filter((d) => (query.status === 'open' ? d.status === 'open' : d.status !== 'open'))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      const pageSize = 20;
      const start = (query.page - 1) * pageSize;
      return wait({
        items: found.slice(start, start + pageSize),
        page: query.page,
        pageSize,
        total: found.length,
        openCount: disputes.filter((d) => d.status === 'open').length,
      });
    },

    resolveDispute: async (id, input) => {
      await wait(null);
      requireNote(input.note);
      const dispute =
        disputes.find((d) => d.id === id) ?? fail(404, 'NOT_FOUND', 'Dispute not found.');
      if (dispute.status !== 'open')
        fail(409, 'INVALID_STATE', 'This dispute is already resolved.');
      dispute.status = input.outcome;
      dispute.resolvedAt = new Date(NOW).toISOString();
      dispute.resolvedBy = ADMIN;
      dispute.note = input.note.trim();
      const session = find(dispute.session.id);
      session.dispute = dispute;
      session.timeline.push(adminStep('disputeResolved', input.note.trim()));
      if (input.outcome === 'reversed') {
        const participant = session.participants.find((p) => p.id === dispute.candidate.id);
        if (participant) participant.noShowReversedAt = new Date(NOW).toISOString();
        session.timeline.push(adminStep('noShowReversed', input.note.trim()));
      }
      return wait(dispute);
    },

    listReliability: (page) => {
      const { windowDays, flagAfterStrikes } = settings.reliability;
      const rows: ReliabilityRow[] = candidates
        .map((candidate) => {
          const record = strikesOf(sessions, candidate.id, windowDays);
          const restriction = restrictions.get(candidate.id) ?? null;
          return {
            candidate,
            strikes: record.strikes,
            lateCancellations: record.late,
            noShows: record.noShows,
            lastStrikeAt: record.last,
            restriction: restriction && Date.parse(restriction.until) > NOW ? restriction : null,
          };
        })
        .filter((row) => row.strikes >= flagAfterStrikes || row.restriction !== null)
        .sort((a, b) => b.strikes - a.strikes);
      const pageSize = 20;
      const start = (page - 1) * pageSize;
      return wait({
        items: rows.slice(start, start + pageSize),
        page,
        pageSize,
        total: rows.length,
      });
    },

    restrict: async ({ userId, days, note }) => {
      await wait(null);
      const details: Array<{ field: string; issue: string }> = [];
      if (!Number.isInteger(days) || days < 1 || days > MAX_RESTRICTION_DAYS) {
        details.push({ field: 'days', issue: 'range' });
      }
      if (!note.trim()) details.push({ field: 'note', issue: 'required' });
      if (details.length) fail(400, 'VALIDATION_FAILED', 'Check the restriction.', details);
      restrictions.set(userId, {
        until: new Date(NOW + days * DAY_MS).toISOString(),
        note: note.trim(),
        by: ADMIN,
      });
    },

    liftRestriction: async (userId) => {
      await wait(null);
      restrictions.delete(userId);
    },

    getSettings: () => wait(settingsResponse()),

    saveSettings: async (next) => {
      await wait(null);
      const errors = settingsErrors(next);
      if (Object.keys(errors).length > 0) {
        fail(
          400,
          'VALIDATION_FAILED',
          'Some settings are not valid.',
          Object.keys(errors).map((field) => ({
            field,
            issue:
              field === 'visibility.private'
                ? 'required'
                : field === 'customLength.max'
                  ? 'order'
                  : 'range',
          })),
        );
      }
      settings = {
        ...structuredClone(next),
        sessionLengths: [...new Set(next.sessionLengths)].sort((a, b) => a - b),
      };
      updatedAt = new Date().toISOString();
      return wait(settingsResponse());
    },

    getUserSessions: (id) => {
      const theirs = sessions.filter(
        (s) => s.organiser.id === id || s.participants.some((p) => p.id === id),
      );
      const record = strikesOf(sessions, id, settings.reliability.windowDays);
      const everNoShow = theirs.filter((s) =>
        s.participants.some((p) => p.id === id && p.noShowAt && !p.noShowReversedAt),
      ).length;
      const restriction = restrictions.get(id) ?? null;
      return wait({
        totals: {
          completed: theirs.filter((s) => s.status === 'completed').length,
          cancelled: theirs.filter((s) => s.status === 'cancelled').length,
          noShows: everNoShow,
          lateCancellations: theirs.filter(
            (s) =>
              s.cancellation?.by?.id === id && s.cancellation.isLate && !s.cancellation.lateCleared,
          ).length,
          strikes: record.strikes,
          minutesPractised: theirs
            .filter((s) => s.status === 'completed')
            .reduce((sum, s) => sum + s.minutes, 0),
          ...feedbackTotals(sessions, id),
        },
        restriction: restriction && Date.parse(restriction.until) > NOW ? restriction : null,
        recent: [...theirs]
          .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
          .slice(0, 20)
          .map(summaryOf),
      });
    },
  };
}
