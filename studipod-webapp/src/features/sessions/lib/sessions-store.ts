import { create } from 'zustand';

import { SAMPLE_HISTORY } from './sample-history';
import {
  INCOMING_REQUESTS,
  UPCOMING_SESSIONS,
  type IncomingRequest,
  type PastSession,
  type TimeSlot,
  type UpcomingSession,
} from './sample-sessions';

/**
 * Sessions held in memory for this visit, so changes made in one place show everywhere
 * (accepting a request adds it to Upcoming, a new invitation appears in the list). UI only:
 * nothing is sent anywhere, and a reload starts from the sample data again.
 */
type SessionsState = {
  upcoming: readonly UpcomingSession[];
  requests: readonly IncomingRequest[];
  history: readonly PastSession[];
  /** Sessions already added to the candidate's own calendar. */
  inCalendar: readonly string[];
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
  reset: () => void;
};

const INITIAL: SessionsState = {
  upcoming: UPCOMING_SESSIONS,
  requests: INCOMING_REQUESTS,
  history: SAMPLE_HISTORY,
  inCalendar: [],
};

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
                { kind: 'newTimeProposed' as const, at: 'Today, 16:50' },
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
      group: 'thisWeek',
      weekday: request.weekday,
      dayOfMonth: request.dayOfMonth,
      date: request.date,
      start: request.start,
      end: request.end,
      minutes: request.minutes,
      isToday: false,
      visibility: 'private',
      joinOpensAt: request.start,
      timeline: [
        { kind: 'proposed', by: 'partner', at: `${request.sent}` },
        { kind: 'confirmed', by: 'you', at: 'Today, 16:50' },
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
