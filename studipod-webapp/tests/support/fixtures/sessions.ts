import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { HYDRATION_TODAY } from '@/features/calendar/lib/calendar-clock';
import { DEFAULT_BOOKING_RULES } from '@/features/sessions/api/contract';
import {
  registerPeople,
  type IncomingRequest,
  type PastSession,
  type Person,
  type TimeSlot,
  type UpcomingSession,
} from '@/features/sessions/lib/session-model';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';

/**
 * Sessions test data (design 17 "Sessions & bookings"). "Today" is Thursday 26 November and
 * times are in Europe/London (GMT+0).
 */

export const PEOPLE: Readonly<Record<string, Person>> = {
  sarah: person('sarah', 'Sarah Kelly', 'SK', 'rose', 'Manchester', { isOnline: true }),
  rahul: person('rahul', 'Rahul Patel', 'RP', 'blue', 'London'),
  chidi: person('chidi', 'Chidi Okafor', 'CO', 'green', 'Leeds', { isOnline: true }),
  ben: person('ben', 'Ben Turner', 'BT', 'amber', 'Bristol'),
  tom: person('tom', 'Tom Walker', 'TW', 'blue', 'Bristol', { isOnline: true }),
  maya: person('maya', 'Maya Thompson', 'MT', 'rose', 'Glasgow'),
  joseph: person('joseph', 'Joseph Adeyemi', 'JA', 'amber', 'Cardiff'),
  ifeoma: person('ifeoma', 'Ifeoma Nwosu', 'IN', 'green', 'Birmingham', {
    isOnline: true,
    isConnected: false,
  }),
};

function person(
  id: string,
  name: string,
  initials: string,
  tone: AvatarTone,
  city: string,
  extra: Partial<Pick<Person, 'isOnline' | 'isConnected'>> = {},
): Person {
  return {
    id,
    name,
    firstName: name.split(' ')[0] ?? name,
    initials,
    tone,
    profession: 'Medical doctor',
    city,
    isSameTimezone: true,
    isOnline: extra.isOnline ?? false,
    isConnected: extra.isConnected ?? true,
  };
}

export const UPCOMING_SESSIONS: readonly UpcomingSession[] = [
  {
    id: 'pharmacology-practice',
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    exam: 'Final FRCA',
    partnerId: 'sarah',
    status: 'confirmed',
    group: 'today',
    weekday: 'Thu',
    dayOfMonth: 26,
    date: 'Thu 26 Nov',
    start: '19:00',
    end: '20:00',
    minutes: 60,
    isToday: true,
    visibility: 'private',
    joinOpensAt: '18:50',
    timeline: [
      { kind: 'proposed', by: 'partner', at: 'Wed 25 Nov, 8:22 PM' },
      { kind: 'confirmed', by: 'you', at: 'Wed 25 Nov, 8:25 PM' },
      { kind: 'inProgress', startsAt: 'today at 7:00 PM' },
      { kind: 'completed' },
    ],
  },
  {
    id: 'physics-clinical-measurement',
    title: 'Physics & clinical measurement',
    subject: 'Physics & clinical measurement',
    exam: 'Final FRCA',
    partnerId: 'rahul',
    status: 'proposed',
    group: 'thisWeek',
    weekday: 'Sat',
    dayOfMonth: 28,
    date: 'Sat 28 Nov',
    start: '10:00',
    end: '11:00',
    minutes: 60,
    isToday: false,
    visibility: 'private',
    expires: 'Wed 2 Dec',
    joinOpensAt: '09:50',
    timeline: [
      { kind: 'proposed', by: 'you', at: 'Wed 25 Nov, 6:40 PM' },
      { kind: 'partnerAnswers' },
      { kind: 'inProgress', startsAt: 'Sat 28 Nov at 10:00 AM' },
      { kind: 'completed' },
    ],
  },
  {
    id: 'exam-practice',
    title: 'Exam practice',
    subject: 'Exam practice',
    exam: 'Final FRCA',
    partnerId: 'chidi',
    status: 'confirmed',
    group: 'nextWeek',
    weekday: 'Tue',
    dayOfMonth: 1,
    date: 'Tue 1 Dec',
    start: '19:00',
    end: '20:00',
    minutes: 60,
    isToday: false,
    visibility: 'private',
    joinOpensAt: '18:50',
    timeline: [
      { kind: 'proposed', by: 'partner', at: 'Fri 20 Nov, 8:14 PM' },
      { kind: 'confirmed', by: 'you', at: 'Fri 20 Nov, 8:30 PM' },
      { kind: 'inProgress', startsAt: 'Tue 1 Dec at 7:00 PM' },
      { kind: 'completed' },
    ],
  },
];

export const SHARED_FREE_TIMES: readonly TimeSlot[] = [
  {
    id: 'thu-3-dec',
    date: 'Thu 3 Dec',
    start: '19:00',
    end: '20:00',
    // As the API sends it: the exact start, local time.
    startsAt: new Date(2026, 11, 3, 19, 0).toISOString(),
  },
  { id: 'sat-5-dec', date: 'Sat 5 Dec', start: '10:00', end: '11:00' },
  { id: 'tue-8-dec', date: 'Tue 8 Dec', start: '19:00', end: '20:00' },
  { id: 'thu-10-dec', date: 'Thu 10 Dec', start: '19:00', end: '20:00' },
];

export const INCOMING_REQUESTS: readonly IncomingRequest[] = [
  {
    id: 'maya-physiology',
    partnerId: 'maya',
    subject: 'Physiology',
    exam: 'Final FRCA',
    weekday: 'Sun',
    dayOfMonth: 29,
    date: 'Sun 29 Nov',
    start: '14:00',
    end: '15:00',
    minutes: 60,
    fit: 'your extra time on Sun 29 Nov',
    sent: 'Wed 25 Nov',
    expires: 'Wed 2 Dec',
  },
  {
    id: 'joseph-clinical-anaesthesia',
    partnerId: 'joseph',
    subject: 'Clinical anaesthesia',
    exam: 'Final FRCA',
    weekday: 'Mon',
    dayOfMonth: 30,
    date: 'Mon 30 Nov',
    start: '20:00',
    end: '21:00',
    minutes: 60,
    fit: 'your Monday 6:00 PM–10:00 PM',
    sent: 'Tue 24 Nov',
    expires: 'Tue 1 Dec',
  },
];

/**
 * Past sessions for History, newest first: 23 in all (19 completed, 1 cancelled, 1 no-show,
 * 2 declined), as in the design's filter counts. Feedback is open for the newest (Rate) and
 * given for the one before (see ../../feedback/lib/sample-feedback).
 */
export const SAMPLE_HISTORY: readonly PastSession[] = [
  {
    ...row('h1', 'Mon 23 Nov', '19:00', 'Physics & clinical measurement', 'rahul', 60),
    feedback: { status: 'open', closesAt: 'Mon 30 Nov', rating: null },
  },
  {
    ...row('h2', 'Fri 20 Nov', '19:00', 'Exam practice', 'chidi', 60),
    feedback: { status: 'given', closesAt: 'Fri 27 Nov', rating: 4 },
  },
  row('h3', 'Wed 18 Nov', '19:00', 'Pharmacology practice', 'sarah', 60),
  row('h4', 'Sat 14 Nov', '10:00', 'Clinical anaesthesia', 'ben', null, 'noShow', 'partner'),
  row('h5', 'Thu 12 Nov', '18:30', 'Physiology', 'sarah', 45),
  row('h6', 'Mon 9 Nov', '19:00', 'Physics & clinical measurement', 'rahul', 60),
  row('h7', 'Thu 5 Nov', '19:00', 'Pharmacology', 'rahul', null, 'cancelled', 'partner'),
  row('h8', 'Wed 4 Nov', '19:00', 'Intensive care medicine', 'ben', 60),
  row('h9', 'Mon 2 Nov', '19:00', 'Physiology', 'chidi', 60),
  row('h10', 'Sat 31 Oct', '10:00', 'Exam practice', 'sarah', 90),
  row('h11', 'Thu 29 Oct', '19:00', 'Pharmacology', 'chidi', 60),
  row('h12', 'Tue 27 Oct', '19:00', 'Clinical anaesthesia', 'joseph', null, 'declined', 'you'),
  row('h13', 'Mon 26 Oct', '19:00', 'Physics & clinical measurement', 'rahul', 60),
  row('h14', 'Thu 22 Oct', '18:30', 'Physiology', 'sarah', 45),
  row('h15', 'Tue 20 Oct', '19:00', 'Intensive care medicine', 'ben', 60),
  row('h16', 'Sat 17 Oct', '10:00', 'Exam practice', 'chidi', 60),
  row('h17', 'Thu 15 Oct', '19:00', 'Pharmacology', 'sarah', 60),
  row('h18', 'Mon 12 Oct', '20:00', 'Physiology', 'maya', null, 'declined', 'partner'),
  row('h19', 'Thu 8 Oct', '19:00', 'Clinical anaesthesia', 'chidi', 60),
  row('h20', 'Mon 5 Oct', '19:00', 'Physics & clinical measurement', 'rahul', 60),
  row('h21', 'Thu 1 Oct', '19:00', 'Pharmacology', 'sarah', 30),
  row('h22', 'Mon 28 Sep', '19:00', 'Physiology', 'chidi', 60),
  row('h23', 'Thu 24 Sep', '19:00', 'Exam practice', 'sarah', 60),
];

function row(
  id: string,
  date: string,
  start: string,
  subject: string,
  partnerId: string,
  minutes: number | null,
  outcome: PastSession['outcome'] = 'completed',
  by?: PastSession['by'],
): PastSession {
  return { id, date, start, subject, partnerId, minutes, outcome, ...(by ? { by } : {}) };
}

/** The sessions store as the screens show it with these sessions (no API behind it). */
export const SAMPLE_STATE = {
  status: 'ready' as const,
  rules: DEFAULT_BOOKING_RULES,
  weekly: null,
  overview: null,
  partners: null,
  exams: null,
  remote: null,
  retry: null,
  upcoming: UPCOMING_SESSIONS,
  requests: INCOMING_REQUESTS,
  history: SAMPLE_HISTORY,
  inCalendar: [],
  freeTimes: SHARED_FREE_TIMES,
  today: HYDRATION_TODAY,
};

/** Registers the test people and puts the test sessions in the store. */
export function seedSampleSessions(): void {
  registerPeople(Object.values(PEOPLE));
  useSessionsStore.setState(SAMPLE_STATE);
}

/** The test candidate's exam in My exams, with the subjects New session offers. */
export const MY_FINAL_FRCA = {
  id: 'final-frca',
  name: 'Final FRCA',
  countryCode: 'GB',
  countryName: 'United Kingdom',
  categoryId: null,
  categoryName: null,
  organisation: 'Royal College of Anaesthetists',
  isPrimary: true,
  isListed: true,
  examMonth: '2027-09',
  examDays: [],
  subjects: [
    'Pharmacology',
    'Physiology',
    'Physics & clinical measurement',
    'Clinical anaesthesia',
    'Exam practice',
  ],
  weakAreas: [],
} as const;
