import type { PastSession } from './sample-sessions';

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
