import { create } from 'zustand';

import { nowMinutes, SAMPLE_TODAY } from '@/features/calendar/lib/calendar-clock';
import {
  daysBetween,
  toClock,
  toMinutes,
  type IsoDate,
} from '@/features/calendar/lib/calendar-dates';

import { SAMPLE_HISTORY } from './sample-history';
import {
  INCOMING_REQUESTS,
  longWeekday,
  SHARED_FREE_TIMES,
  UPCOMING_SESSIONS,
  type IncomingRequest,
  type PastSession,
  type TimeSlot,
  type UpcomingSession,
} from './sample-sessions';
import { groupFor, isoOfLabel, shiftRecord } from './session-dates';

/**
 * Sessions held in memory for this visit, so changes made in one place show everywhere
 * (accepting a request adds it to Upcoming, a new invitation appears in the list). UI only:
 * nothing is sent anywhere, and a reload starts from the sample data again.
 *
 * The sample is written for Thursday 26 November; once the page knows the real date it is
 * moved onto it (moveTo), the same way the Calendar moves it, so both show the same days.
 */
type SessionsState = {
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
  cancelSession: (id: string) => void;
  rescheduleSession: (id: string, slot: TimeSlot) => void;
  markNoShow: (id: string) => void;
  acceptRequest: (id: string) => UpcomingSession | null;
  declineRequest: (id: string) => void;
  suggestTime: (id: string, slot: TimeSlot) => void;
  /** Withdraws a session you proposed that hasn't been answered yet. */
  withdrawRequest: (sessionId: string) => void;
  /** A new invitation from New session: shows in Upcoming as Proposed. */
  addProposedSession: (session: UpcomingSession) => void;
  /** Moves every date onto a new today, keeping each one's distance from today. */
  moveTo: (today: IsoDate) => void;
  reset: () => void;
};

const INITIAL: SessionsState = {
  upcoming: UPCOMING_SESSIONS,
  requests: INCOMING_REQUESTS,
  history: SAMPLE_HISTORY,
  inCalendar: [],
  freeTimes: SHARED_FREE_TIMES,
  today: SAMPLE_TODAY,
};

/** Join opens this many minutes before a session starts. */
const JOIN_OPENS_EARLY_MINUTES = 10;

/** "Today, 17:05" for timeline steps that happen now. */
function nowStep(): string {
  return `Today, ${toClock(nowMinutes())}`;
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

function moveState(state: SessionsState, today: IsoDate): Partial<SessionsState> {
  const days = daysBetween(state.today, today);
  if (days === 0) return {};
  const near = state.today;
  return {
    today,
    upcoming: state.upcoming.map((session) => {
      const moved = shiftRecord(session, near, days);
      return { ...moved, ...datedFields(moved.date, today) };
    }),
    requests: state.requests.map((request) => {
      const moved = shiftRecord(request, near, days);
      const { weekday, dayOfMonth } = datedFields(moved.date, today);
      // "Fits your Monday 18:00–22:00": the weekday follows the date.
      const fit = moved.fit.replace(longWeekday(request.weekday), longWeekday(weekday));
      return { ...moved, weekday, dayOfMonth, fit };
    }),
    history: shiftRecord(state.history, near, days),
    freeTimes: shiftRecord(state.freeTimes, near, days),
  };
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
  ...INITIAL,

  addToCalendar: (id) =>
    set((state) =>
      state.inCalendar.includes(id) ? state : { inCalendar: [...state.inCalendar, id] },
    ),

  cancelSession: (id) =>
    set((state) => {
      const session = state.upcoming.find((entry) => entry.id === id);
      if (!session) return state;
      return {
        upcoming: state.upcoming.filter((entry) => entry.id !== id),
        history: [toHistory(session, 'cancelled', 'you'), ...state.history],
      };
    }),

  rescheduleSession: (id, slot) =>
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
    })),

  markNoShow: (id) =>
    set((state) => {
      const session = state.upcoming.find((entry) => entry.id === id);
      if (!session) return state;
      return {
        upcoming: state.upcoming.filter((entry) => entry.id !== id),
        history: [toHistory(session, 'noShow', 'partner'), ...state.history],
      };
    }),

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
      joinOpensAt: toClock(toMinutes(request.start) - JOIN_OPENS_EARLY_MINUTES),
      timeline: [
        { kind: 'proposed', by: 'partner', at: `${request.sent}` },
        { kind: 'confirmed', by: 'you', at: nowStep() },
        { kind: 'inProgress', startsAt: `${request.date} at ${request.start}` },
        { kind: 'completed' },
      ],
    };
    set((state) => ({
      requests: state.requests.filter((entry) => entry.id !== id),
      upcoming: [...state.upcoming, session],
      inCalendar: [...state.inCalendar, session.id],
    }));
    return session;
  },

  declineRequest: (id) =>
    set((state) => {
      const request = state.requests.find((entry) => entry.id === id);
      if (!request) return state;
      return {
        requests: state.requests.filter((entry) => entry.id !== id),
        history: [toHistory(request, 'declined', 'you'), ...state.history],
      };
    }),

  suggestTime: (id, slot) =>
    set((state) => ({
      requests: state.requests.map((entry) =>
        entry.id === id ? { ...entry, suggested: slot } : entry,
      ),
    })),

  withdrawRequest: (sessionId) =>
    set((state) => ({ upcoming: state.upcoming.filter((entry) => entry.id !== sessionId) })),

  addProposedSession: (session) => set((state) => ({ upcoming: [...state.upcoming, session] })),

  moveTo: (today) => set((state) => moveState(state, today)),

  reset: () => set(INITIAL),
}));

/** Sessions you proposed that are still waiting for the partner: "Sent by you" in Requests. */
export function sentRequestsOf(upcoming: readonly UpcomingSession[]): UpcomingSession[] {
  return upcoming.filter(
    (entry) =>
      entry.status === 'proposed' &&
      entry.timeline.some((step) => step.kind === 'proposed' && step.by === 'you'),
  );
}
