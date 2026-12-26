import { create } from 'zustand';

import { nowMinutes, HYDRATION_TODAY } from '@/features/calendar/lib/calendar-clock';
import { toClock, toMinutes, type IsoDate } from '@/features/calendar/lib/calendar-dates';
import { formatClock, formatClockMinutes } from '@/lib/utilities/clock';

import {
  DEFAULT_BOOKING_RULES,
  type BookingRules,
  type CandidateCancelReason,
  type SessionsOverview,
  type WeeklyAllowance,
} from '../api';
import {
  registerPeople,
  type IncomingRequest,
  type PastFeedback,
  type PastSession,
  type TimeSlot,
  type UpcomingSession,
} from './session-model';
import { mapOverview } from './session-mapper';
import { groupFor, isoOfLabel } from './session-dates';

/**
 * The candidate's sessions, shared by Sessions, Calendar and Home so a change made in one
 * place shows everywhere (accepting a request adds it to Upcoming).
 *
 * The sessions come from the API (see SessionsSync): each action updates the screen at once
 * and is sent to the API through `remote`, and the answer replaces the screen's copy.
 */
export type SessionsStatus = 'loading' | 'ready' | 'error';

/** A change to send to the API once the screen shows it. */
export type RemoteChange =
  | { kind: 'accept'; id: string }
  | { kind: 'decline'; id: string }
  | { kind: 'newTime'; id: string; startsAt: string }
  | { kind: 'withdraw'; id: string }
  | { kind: 'cancel'; id: string; reason: CandidateCancelReason; message?: string }
  | { kind: 'noShow'; id: string; userId: string }
  | { kind: 'dispute'; id: string; message?: string };

export type CancelDetails = { reason: CandidateCancelReason; message?: string };

/** An exam the candidate is preparing for (New session sends its id). */
export type ExamChoice = { id: string; name: string };

type SessionsState = {
  status: SessionsStatus;
  /** Booking rules from the admin dashboard (today's values until the API answers). */
  rules: BookingRules;
  /** Sessions you can still propose this week; null until the API answers. */
  weekly: WeeklyAllowance | null;
  /** The last answer from the API, mapped again when the date changes. */
  overview: SessionsOverview | null;
  /** Connected partners from the API (New session's picker); null until it answers. */
  partners: readonly string[] | null;
  /** Your exams from the API; null until it answers. */
  exams: readonly ExamChoice[] | null;
  /** Sends a change to the API; null until SessionsSync connects. */
  remote: ((change: RemoteChange) => void) | null;
  /** Loads the sessions again (Try again). */
  retry: (() => void) | null;
  upcoming: readonly UpcomingSession[];
  requests: readonly IncomingRequest[];
  history: readonly PastSession[];
  /** Sessions already added to the candidate's own calendar. */
  inCalendar: readonly string[];
  /** Free times shared with partners, offered when rescheduling or suggesting a time. */
  freeTimes: readonly TimeSlot[];
  /** The day the dates above are written for. */
  today: IsoDate;
};

type SessionsActions = {
  addToCalendar: (id: string) => void;
  cancelSession: (id: string, details?: CancelDetails) => void;
  rescheduleSession: (id: string, slot: TimeSlot) => void;
  markNoShow: (id: string) => void;
  /** Disputes a no-show marked against you (History). */
  disputeNoShow: (id: string, message?: string) => void;
  /** Feedback given on the feedback page: History shows the rating at once. */
  setFeedback: (id: string, feedback: Pick<PastFeedback, 'status' | 'rating'>) => void;
  acceptRequest: (id: string) => UpcomingSession | null;
  declineRequest: (id: string) => void;
  suggestTime: (id: string, slot: TimeSlot) => void;
  /** Withdraws a session you proposed that hasn't been answered yet. */
  withdrawRequest: (sessionId: string) => void;
  /** Moves every date onto a new today, keeping each one's distance from today. */
  moveTo: (today: IsoDate) => void;
  /** The API's answer: replaces every session and the rules. */
  hydrate: (overview: SessionsOverview, today: IsoDate) => void;
  setStatus: (status: SessionsStatus) => void;
  setFreeTimes: (freeTimes: readonly TimeSlot[]) => void;
  setPartners: (partners: readonly string[]) => void;
  setExams: (exams: readonly ExamChoice[]) => void;
  connect: (remote: SessionsState['remote'], retry: SessionsState['retry']) => void;
  reset: () => void;
};

/** Nothing to show until the API answers. */
const INITIAL_STATE: SessionsState = {
  status: 'loading',
  rules: DEFAULT_BOOKING_RULES,
  weekly: null,
  overview: null,
  partners: null,
  exams: null,
  remote: null,
  retry: null,
  upcoming: [],
  requests: [],
  history: [],
  inCalendar: [],
  freeTimes: [],
  today: HYDRATION_TODAY,
};

/** "Today, 5:05 PM" for timeline steps that happen now. */
function nowStep(): string {
  return `Today, ${formatClockMinutes(nowMinutes())}`;
}

/** Day fields that follow from a session's date label, and where it sits in Upcoming. */
function datedFields(date: string, today: IsoDate) {
  const iso = isoOfLabel(date, today);
  const [weekday = '', dayText = '0'] = date.split(' ');
  return {
    weekday,
    dayOfMonth: Number(dayText),
    group: iso ? groupFor(iso, today) : ('later' as const),
    isToday: iso === today,
  };
}

/** The API's sessions mapped onto `today`. */
function liveState(overview: SessionsOverview, today: IsoDate): Partial<SessionsState> {
  const mapped = mapOverview(overview, { today, now: new Date() });
  registerPeople(mapped.people);
  return {
    today,
    overview,
    rules: overview.settings,
    weekly: overview.weekly,
    upcoming: mapped.upcoming,
    requests: mapped.requests,
    history: mapped.history,
  };
}

function moveState(state: SessionsState, today: IsoDate): Partial<SessionsState> {
  // Sessions carry real dates: map them again for the new day instead of moving them.
  if (state.today === today) return {};
  return state.overview ? liveState(state.overview, today) : { today };
}

function toHistory(
  session: Pick<UpcomingSession, 'id' | 'date' | 'start' | 'subject' | 'partnerId'>,
  outcome: PastSession['outcome'],
  by: PastSession['by'],
): PastSession {
  return {
    id: `past-${session.id}`,
    date: session.date,
    start: session.start,
    subject: session.subject,
    partnerId: session.partnerId,
    minutes: null,
    outcome,
    ...(by ? { by } : {}),
  };
}

export const useSessionsStore = create<SessionsState & SessionsActions>((set, get) => ({
  ...INITIAL_STATE,

  addToCalendar: (id) =>
    set((state) =>
      state.inCalendar.includes(id) ? state : { inCalendar: [...state.inCalendar, id] },
    ),

  cancelSession: (id, details = { reason: 'cameUp' }) => {
    set((state) => {
      const session = state.upcoming.find((entry) => entry.id === id);
      if (!session) return state;
      return {
        upcoming: state.upcoming.filter((entry) => entry.id !== id),
        history: [toHistory(session, 'cancelled', 'you'), ...state.history],
      };
    });
    get().remote?.({ kind: 'cancel', id, ...details });
  },

  rescheduleSession: (id, slot) => {
    set((state) => ({
      upcoming: state.upcoming.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              status: 'rescheduled' as const,
              proposedTime: { date: slot.date, start: slot.start },
              timeline: [
                ...entry.timeline.filter(
                  (step) => step.kind === 'proposed' || step.kind === 'confirmed',
                ),
                { kind: 'newTimeProposed' as const, at: nowStep() },
                { kind: 'partnerAnswers' as const },
              ],
            }
          : entry,
      ),
    }));
    if (slot.startsAt) get().remote?.({ kind: 'newTime', id, startsAt: slot.startsAt });
  },

  markNoShow: (id) => {
    const session = get().upcoming.find((entry) => entry.id === id);
    set((state) => {
      if (!session) return state;
      return {
        upcoming: state.upcoming.filter((entry) => entry.id !== id),
        history: [toHistory(session, 'noShow', 'partner'), ...state.history],
      };
    });
    if (session) get().remote?.({ kind: 'noShow', id, userId: session.partnerId });
  },

  disputeNoShow: (id, message) => {
    set((state) => ({
      history: state.history.map((entry) =>
        entry.id === id ? { ...entry, dispute: 'open' as const, canDispute: false } : entry,
      ),
    }));
    get().remote?.({ kind: 'dispute', id, ...(message ? { message } : {}) });
  },

  setFeedback: (id, feedback) =>
    set((state) => ({
      history: state.history.map((entry) =>
        entry.id === id
          ? { ...entry, feedback: { closesAt: entry.feedback?.closesAt ?? '', ...feedback } }
          : entry,
      ),
    })),

  acceptRequest: (id) => {
    const request = get().requests.find((entry) => entry.id === id);
    if (!request) return null;
    const session: UpcomingSession = {
      id: `session-${request.id}`,
      title: request.subject,
      subject: request.subject,
      exam: request.exam,
      partnerId: request.partnerId,
      status: 'confirmed',
      ...datedFields(request.date, get().today),
      date: request.date,
      start: request.start,
      end: request.end,
      minutes: request.minutes,
      visibility: 'private',
      joinOpensAt: toClock(toMinutes(request.start) - get().rules.joinOpensMinutes),
      timeline: [
        { kind: 'proposed', by: 'partner', at: `${request.sent}` },
        { kind: 'confirmed', by: 'you', at: nowStep() },
        { kind: 'inProgress', startsAt: `${request.date} at ${formatClock(request.start)}` },
        { kind: 'completed' },
      ],
    };
    set((state) => ({
      requests: state.requests.filter((entry) => entry.id !== id),
      upcoming: [...state.upcoming, session],
      inCalendar: [...state.inCalendar, session.id],
    }));
    get().remote?.({ kind: 'accept', id });
    return session;
  },

  declineRequest: (id) => {
    set((state) => {
      const request = state.requests.find((entry) => entry.id === id);
      if (!request) return state;
      return {
        requests: state.requests.filter((entry) => entry.id !== id),
        // A declined new time keeps the booked session: nothing moves to History.
        history: request.replaces
          ? state.history
          : [toHistory(request, 'declined', 'you'), ...state.history],
      };
    });
    get().remote?.({ kind: 'decline', id });
  },

  suggestTime: (id, slot) => {
    set((state) => ({
      requests: state.requests.map((entry) =>
        entry.id === id ? { ...entry, suggested: slot } : entry,
      ),
    }));
    if (slot.startsAt) get().remote?.({ kind: 'newTime', id, startsAt: slot.startsAt });
  },

  withdrawRequest: (sessionId) => {
    set((state) => ({ upcoming: state.upcoming.filter((entry) => entry.id !== sessionId) }));
    get().remote?.({ kind: 'withdraw', id: sessionId });
  },

  moveTo: (today) => set((state) => moveState(state, today)),

  hydrate: (overview, today) => set({ status: 'ready', ...liveState(overview, today) }),

  setStatus: (status) => set({ status }),

  setFreeTimes: (freeTimes) => set({ freeTimes }),

  setPartners: (partners) => set({ partners }),

  setExams: (exams) => set({ exams }),

  connect: (remote, retry) => set({ remote, retry }),

  reset: () => set(INITIAL_STATE),
}));

/** The booking rules the screens follow. */
export function useBookingRules(): BookingRules {
  return useSessionsStore((state) => state.rules);
}

/** Sessions you proposed that are still waiting for the partner: "Sent by you" in Requests. */
export function sentRequestsOf(upcoming: readonly UpcomingSession[]): UpcomingSession[] {
  return upcoming.filter(
    (entry) =>
      entry.status === 'proposed' &&
      entry.timeline.some((step) => step.kind === 'proposed' && step.by === 'you'),
  );
}
