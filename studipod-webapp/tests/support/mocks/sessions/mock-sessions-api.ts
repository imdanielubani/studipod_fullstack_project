import { mockFeedbackLedger, type FeedbackLedger } from '../feedback/feedback-ledger';
import { closesAtOf, feedbackStatusOf } from '../feedback/feedback-rules';
import { ApiError } from '@/lib/api/api-error';

import {
  hasPerson as isRegistered,
  personOf as registeredPerson,
  type Person,
} from '@/features/sessions/lib/session-model';

import { PEOPLE } from '../../fixtures/sessions';
import {
  DEFAULT_BOOKING_RULES,
  DISPUTE_WINDOW_DAYS,
  SESSIONS_ERROR_CODES,
  type ApiSession,
  type FreeSlot,
  type SessionFeedbackSummary,
  type SessionPerson,
  type SessionsApi,
  type SessionsOverview,
  type TimelineKind,
} from '@/features/sessions/api/contract';

/**
 * In-memory Sessions API for tests: the test sessions, placed around the device's today,
 * answering every call the way studipod-backend does.
 */

const hasPerson = (id: string) => isRegistered(id) || Object.hasOwn(PEOPLE, id);
const personOf = (id: string): Person => PEOPLE[id] ?? registeredPerson(id);

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const WEEKLY_LIMIT = 10;
const EXAM = { id: 'final-frca', name: 'Final FRCA' };

type Seed = {
  id: string;
  partner: keyof typeof PEOPLE;
  subject: string;
  /** Days after today, and the local start time. */
  day: number;
  at: string;
  minutes: number;
  status: ApiSession['status'];
  myRole: ApiSession['myRole'];
  /** When it was proposed: days after today and a time. */
  proposedDay?: number;
  proposedAt?: string;
  cancelledBy?: 'you' | 'partner';
  noShow?: 'you' | 'partner';
  disputed?: boolean;
};

const SEEDS: readonly Seed[] = [
  // Upcoming
  {
    id: 'pharmacology-practice',
    partner: 'sarah',
    subject: 'Pharmacology',
    day: 0,
    at: '19:00',
    minutes: 60,
    status: 'confirmed',
    myRole: 'invitee',
    proposedDay: -1,
    proposedAt: '20:22',
  },
  {
    id: 'physics-clinical-measurement',
    partner: 'rahul',
    subject: 'Physics & clinical measurement',
    day: 2,
    at: '10:00',
    minutes: 60,
    status: 'proposed',
    myRole: 'organiser',
    proposedDay: -1,
    proposedAt: '18:40',
  },
  {
    id: 'exam-practice',
    partner: 'chidi',
    subject: 'Exam practice',
    day: 5,
    at: '19:00',
    minutes: 60,
    status: 'confirmed',
    myRole: 'invitee',
    proposedDay: -6,
    proposedAt: '20:14',
  },
  // Requests for you
  {
    id: 'maya-physiology',
    partner: 'maya',
    subject: 'Physiology',
    day: 3,
    at: '14:00',
    minutes: 60,
    status: 'proposed',
    myRole: 'invitee',
    proposedDay: -1,
    proposedAt: '09:10',
  },
  {
    id: 'joseph-clinical-anaesthesia',
    partner: 'joseph',
    subject: 'Clinical anaesthesia',
    day: 4,
    at: '20:00',
    minutes: 60,
    status: 'proposed',
    myRole: 'invitee',
    proposedDay: -2,
    proposedAt: '19:30',
  },
  // History
  {
    id: 'h0',
    partner: 'tom',
    subject: 'Exam practice',
    day: -2,
    at: '19:00',
    minutes: 60,
    status: 'noShow',
    myRole: 'invitee',
    noShow: 'you',
  },
  {
    id: 'h1',
    partner: 'rahul',
    subject: 'Physics & clinical measurement',
    day: -3,
    at: '19:00',
    minutes: 60,
    status: 'completed',
    myRole: 'organiser',
  },
  {
    id: 'h2',
    partner: 'chidi',
    subject: 'Exam practice',
    day: -6,
    at: '19:00',
    minutes: 60,
    status: 'completed',
    myRole: 'invitee',
  },
  {
    id: 'h3',
    partner: 'sarah',
    subject: 'Pharmacology practice',
    day: -8,
    at: '19:00',
    minutes: 60,
    status: 'completed',
    myRole: 'organiser',
  },
  {
    id: 'h4',
    partner: 'ben',
    subject: 'Clinical anaesthesia',
    day: -12,
    at: '10:00',
    minutes: 60,
    status: 'noShow',
    myRole: 'organiser',
    noShow: 'partner',
  },
  {
    id: 'h5',
    partner: 'sarah',
    subject: 'Physiology',
    day: -14,
    at: '18:30',
    minutes: 45,
    status: 'completed',
    myRole: 'invitee',
  },
  {
    id: 'h6',
    partner: 'rahul',
    subject: 'Pharmacology',
    day: -21,
    at: '19:00',
    minutes: 60,
    status: 'cancelled',
    myRole: 'invitee',
    cancelledBy: 'partner',
  },
  {
    id: 'h7',
    partner: 'joseph',
    subject: 'Clinical anaesthesia',
    day: -30,
    at: '19:00',
    minutes: 60,
    status: 'declined',
    myRole: 'invitee',
  },
  {
    id: 'h8',
    partner: 'maya',
    subject: 'Physiology',
    day: -45,
    at: '20:00',
    minutes: 60,
    status: 'expired',
    myRole: 'organiser',
  },
];

function at(day: number, clock: string, now: Date): Date {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hours, minutes);
  return date;
}

function toSessionPerson(person: Person): SessionPerson {
  return {
    id: person.id,
    fullName: person.name,
    firstName: person.firstName,
    initials: person.initials,
    avatarUrl: null,
    profession: person.profession,
    city: person.city,
    timeZone: null,
    isConnected: person.isConnected,
  };
}

function step(kind: TimelineKind, when: Date, actor: 'you' | 'partner' | 'studipod' | null) {
  return { kind, at: when.toISOString(), actor };
}

function seedSession(seed: Seed, now: Date): ApiSession {
  const person = PEOPLE[seed.partner];
  if (!person) throw new Error(`Unknown sample person: ${seed.partner}`);
  const start = at(seed.day, seed.at, now);
  const end = new Date(start.getTime() + seed.minutes * MINUTE_MS);
  const proposed = at(seed.proposedDay ?? seed.day - 3, seed.proposedAt ?? '18:00', now);
  const proposer = seed.myRole === 'organiser' ? 'you' : 'partner';
  const answerer = seed.myRole === 'organiser' ? 'partner' : 'you';
  const timeline = [step('proposed', proposed, proposer)];
  const isPast = ['completed', 'noShow', 'cancelled'].includes(seed.status);
  if (seed.status === 'confirmed' || isPast) {
    timeline.push(step('confirmed', new Date(proposed.getTime() + 3 * MINUTE_MS), answerer));
  }
  if (seed.status === 'completed') timeline.push(step('completed', end, null));
  if (seed.status === 'declined') timeline.push(step('declined', proposed, answerer));
  if (seed.status === 'expired') timeline.push(step('expired', start, null));
  if (seed.status === 'cancelled') {
    timeline.push(step('cancelled', new Date(start.getTime() - DAY_MS), seed.cancelledBy ?? null));
  }
  if (seed.noShow) {
    timeline.push(
      step(
        'noShow',
        new Date(start.getTime() + 12 * MINUTE_MS),
        seed.noShow === 'you' ? 'partner' : 'you',
      ),
    );
  }
  const participant = {
    ...toSessionPerson(person),
    role: seed.myRole === 'organiser' ? ('invitee' as const) : ('organiser' as const),
    response:
      seed.status === 'proposed' || seed.status === 'expired'
        ? seed.myRole === 'organiser'
          ? ('pending' as const)
          : ('accepted' as const)
        : seed.status === 'declined' && seed.myRole === 'organiser'
          ? ('declined' as const)
          : ('accepted' as const),
    noShowAt:
      seed.noShow === 'partner' ? new Date(start.getTime() + 12 * MINUTE_MS).toISOString() : null,
  };
  return {
    id: seed.id,
    title: seed.subject,
    subject: seed.subject,
    exam: EXAM,
    kind: 'booked',
    visibility: 'private',
    status: seed.status,
    phase: phaseOf(seed.status, start, end, now),
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    minutes: seed.minutes,
    createdAt: proposed.toISOString(),
    organiserId: seed.myRole === 'organiser' ? 'me' : person.id,
    participants: [participant],
    myRole: seed.myRole,
    myResponse:
      seed.status === 'declined' && seed.myRole === 'invitee'
        ? 'declined'
        : seed.status === 'proposed' && seed.myRole === 'invitee'
          ? 'pending'
          : 'accepted',
    expiresAt:
      seed.status === 'proposed'
        ? new Date(
            proposed.getTime() + DEFAULT_BOOKING_RULES.requestExpiryDays * DAY_MS,
          ).toISOString()
        : null,
    pendingTime: null,
    cancellation:
      seed.status === 'cancelled'
        ? {
            by: seed.cancelledBy ?? 'partner',
            reason: 'cameUp',
            isLate: false,
            at: new Date(start.getTime() - DAY_MS).toISOString(),
          }
        : null,
    cancellationMessage: null,
    joinOpensAt: new Date(
      start.getTime() - DEFAULT_BOOKING_RULES.joinOpensMinutes * MINUTE_MS,
    ).toISOString(),
    canMarkNoShowAt: new Date(
      start.getTime() + DEFAULT_BOOKING_RULES.noShowAfterMinutes * MINUTE_MS,
    ).toISOString(),
    dispute: seed.disputed ? { status: 'open' } : null,
    timeline,
  };
}

function phaseOf(
  status: ApiSession['status'],
  start: Date,
  end: Date,
  now: Date,
): ApiSession['phase'] {
  if (status !== 'confirmed') return status === 'proposed' ? 'upcoming' : 'past';
  if (now.getTime() >= end.getTime()) return 'past';
  return now.getTime() >= start.getTime() ? 'inProgress' : 'upcoming';
}

/** Your feedback on a session, from the ledger the mock Feedback API writes to. */
function feedbackOf(
  session: ApiSession,
  ledger: FeedbackLedger,
  now: Date,
): SessionFeedbackSummary | null {
  const given = ledger.get(session.id);
  const status = feedbackStatusOf(
    {
      isCompleted: session.status === 'completed',
      hasPartners: session.participants.some(
        (entry) => entry.response === 'accepted' && entry.noShowAt === null,
      ),
      endsAt: session.endsAt,
    },
    given,
    now,
  );
  if (status === 'unavailable') return null;
  return { status, closesAt: closesAtOf(session.endsAt), rating: given?.rating ?? null };
}

function fail(
  code: string,
  message: string,
  status = 409,
  meta: Record<string, unknown> = {},
): never {
  throw new ApiError({ status, code, message, meta });
}

export function createMockSessionsApi(
  now: () => Date = () => new Date(),
  feedback: FeedbackLedger = mockFeedbackLedger(),
): SessionsApi {
  const sessions = new Map<string, ApiSession>(
    SEEDS.map((seed) => [seed.id, seedSession(seed, now())]),
  );
  let proposedThisWeek = 3;
  let created = 0;

  const find = (id: string): ApiSession => {
    const session = sessions.get(id);
    if (!session) fail(SESSIONS_ERROR_CODES.notFound, 'Session not found.', 404);
    return session;
  };
  const save = (session: ApiSession): ApiSession => {
    sessions.set(session.id, session);
    return structuredClone(session);
  };
  const withStep = (
    session: ApiSession,
    kind: TimelineKind,
    actor: 'you' | 'partner' | null = 'you',
  ) => ({
    ...session,
    timeline: [...session.timeline, step(kind, now(), actor)],
  });
  const settle = (session: ApiSession): ApiSession => {
    const start = new Date(session.startsAt);
    const end = new Date(session.endsAt);
    let next = session;
    if (
      next.status === 'proposed' &&
      next.expiresAt &&
      now().getTime() > Date.parse(next.expiresAt)
    ) {
      next = withStep({ ...next, status: 'expired' }, 'expired', null);
    }
    if (next.status === 'confirmed' && now().getTime() >= end.getTime()) {
      next = withStep({ ...next, status: 'completed' }, 'completed', null);
    }
    next = { ...next, phase: phaseOf(next.status, start, end, now()) };
    return { ...next, feedback: feedbackOf(next, feedback, now()) };
  };
  const all = () => [...sessions.values()].map((session) => save(settle(session)));

  const overview = (): SessionsOverview => {
    const list = all();
    const waitingForYou = (s: ApiSession) =>
      (s.status === 'proposed' && s.myResponse === 'pending' && !s.pendingTime) ||
      s.pendingTime?.proposedBy === 'partner';
    const waitingForThem = (s: ApiSession) =>
      (s.status === 'proposed' && s.myRole === 'organiser' && !s.pendingTime) ||
      (s.status === 'proposed' && s.pendingTime?.proposedBy === 'you');
    return {
      upcoming: list.filter((s) => s.status === 'confirmed' && s.myResponse === 'accepted'),
      incoming: list.filter((s) => s.status !== 'cancelled' && waitingForYou(s)),
      sent: list.filter(waitingForThem),
      history: list
        .filter((s) =>
          ['completed', 'cancelled', 'declined', 'expired', 'noShow'].includes(s.status),
        )
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
      settings: structuredClone(DEFAULT_BOOKING_RULES),
      weekly: {
        used: proposedThisWeek,
        limit: WEEKLY_LIMIT,
        resetsAt: new Date(now().getTime() + 4 * DAY_MS).toISOString(),
      },
    };
  };

  const freeTimes = (minutes: number): FreeSlot[] =>
    [1, 3, 5, 8].map((day) => {
      const start = at(day, day % 2 === 0 ? '10:00' : '19:00', now());
      return {
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + minutes * MINUTE_MS).toISOString(),
      };
    });

  const delay = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(value());
        } catch (error) {
          reject(error);
        }
      }, 250);
    });

  return {
    overview: () => delay(overview),
    get: (id) => delay(() => save(settle(find(id)))),
    freeTimes: (query) => delay(() => freeTimes(query.minutes)),
    create: (input) =>
      delay(() => {
        if (proposedThisWeek >= WEEKLY_LIMIT) {
          fail(SESSIONS_ERROR_CODES.weeklyLimit, 'Weekly limit reached.', 429);
        }
        const invitees = input.inviteeIds.filter(hasPerson).map(personOf);
        if (invitees.length === 0) {
          fail(SESSIONS_ERROR_CODES.notAllowed, 'Invite a connected partner.', 422);
        }
        proposedThisWeek += 1;
        created += 1;
        const isInstant = input.kind === 'instant';
        const start = isInstant ? now() : new Date(input.startsAt);
        const end = new Date(start.getTime() + input.minutes * MINUTE_MS);
        const expiresAt = isInstant
          ? new Date(now().getTime() + DEFAULT_BOOKING_RULES.practiseNowExpirySeconds * 1000)
          : new Date(now().getTime() + DEFAULT_BOOKING_RULES.requestExpiryDays * DAY_MS);
        const session: ApiSession = {
          id: `mock-${created}`,
          title: input.title,
          subject: input.subject,
          exam: EXAM,
          kind: input.kind,
          visibility: input.visibility,
          status: 'proposed',
          phase: 'upcoming',
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          minutes: input.minutes,
          createdAt: now().toISOString(),
          organiserId: 'me',
          participants: invitees.map((person) => ({
            ...toSessionPerson(person),
            role: 'invitee' as const,
            response: 'pending' as const,
            noShowAt: null,
          })),
          myRole: 'organiser',
          myResponse: 'accepted',
          expiresAt: expiresAt.toISOString(),
          pendingTime: null,
          cancellation: null,
          cancellationMessage: null,
          joinOpensAt: new Date(
            start.getTime() - DEFAULT_BOOKING_RULES.joinOpensMinutes * MINUTE_MS,
          ).toISOString(),
          canMarkNoShowAt: new Date(
            start.getTime() + DEFAULT_BOOKING_RULES.noShowAfterMinutes * MINUTE_MS,
          ).toISOString(),
          dispute: null,
          timeline: [step('proposed', now(), 'you')],
        };
        return save(session);
      }),
    accept: (id) =>
      delay(() => {
        const session = find(id);
        if (session.pendingTime?.proposedBy === 'partner') {
          const { startsAt, endsAt } = session.pendingTime;
          return save(
            withStep({ ...session, startsAt, endsAt, pendingTime: null }, 'newTimeAccepted'),
          );
        }
        if (session.status !== 'proposed')
          fail(SESSIONS_ERROR_CODES.invalidState, 'Already answered.');
        return save(
          withStep(
            { ...session, status: 'confirmed', myResponse: 'accepted', expiresAt: null },
            'confirmed',
          ),
        );
      }),
    decline: (id) =>
      delay(() => {
        const session = find(id);
        if (session.pendingTime?.proposedBy === 'partner') {
          return save(withStep({ ...session, pendingTime: null }, 'declined'));
        }
        return save(
          withStep({ ...session, status: 'declined', myResponse: 'declined' }, 'declined'),
        );
      }),
    newTime: (id, startsAt) =>
      delay(() => {
        const session = find(id);
        const endsAt = new Date(Date.parse(startsAt) + session.minutes * MINUTE_MS).toISOString();
        return save(
          withStep(
            { ...session, pendingTime: { startsAt, endsAt, proposedBy: 'you' } },
            'newTimeProposed',
          ),
        );
      }),
    withdraw: (id) =>
      delay(() => {
        const session = find(id);
        if (session.myRole !== 'organiser')
          fail(SESSIONS_ERROR_CODES.notAllowed, 'Not yours.', 403);
        sessions.delete(id);
      }),
    cancel: (id, input) =>
      delay(() => {
        const session = find(id);
        const hours = (Date.parse(session.startsAt) - now().getTime()) / 3_600_000;
        return save(
          withStep(
            {
              ...session,
              status: 'cancelled',
              phase: 'past',
              cancellation: {
                by: 'you',
                reason: input.reason,
                isLate: hours < DEFAULT_BOOKING_RULES.lateCancellationHours,
                at: now().toISOString(),
              },
              cancellationMessage: input.message ?? null,
            },
            'cancelled',
          ),
        );
      }),
    markNoShow: (id, userId) =>
      delay(() => {
        const session = find(id);
        if (now().getTime() < Date.parse(session.canMarkNoShowAt)) {
          fail(SESSIONS_ERROR_CODES.tooEarly, 'Too early to mark a no-show.');
        }
        return save(
          withStep(
            {
              ...session,
              status: 'noShow',
              phase: 'past',
              participants: session.participants.map((entry) =>
                entry.id === userId ? { ...entry, noShowAt: now().toISOString() } : entry,
              ),
            },
            'noShow',
          ),
        );
      }),
    dispute: (id) =>
      delay(() => {
        const session = find(id);
        if (session.dispute) fail(SESSIONS_ERROR_CODES.alreadyDisputed, 'Already disputed.');
        if (now().getTime() - Date.parse(session.endsAt) > DISPUTE_WINDOW_DAYS * DAY_MS) {
          fail(SESSIONS_ERROR_CODES.notAllowed, 'Too late to dispute.', 403);
        }
        return save(withStep({ ...session, dispute: { status: 'open' } }, 'disputed'));
      }),
  };
}
