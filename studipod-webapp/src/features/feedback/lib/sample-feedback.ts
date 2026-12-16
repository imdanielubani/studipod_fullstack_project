import { isoOfLabel } from '@/features/sessions/lib/session-dates';
import { hasPerson, personOf } from '@/features/sessions/lib/sample-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';

import type { FeedbackSubject } from '../api/mock-feedback-api';
import { createFeedbackLedger, type FeedbackLedger } from './feedback-ledger';

/**
 * Feedback for the built-in sample (development and tests without an API): the sessions
 * are the sample History rows, on the dates the Sessions store has moved them to. "h2" was
 * rated the day after it took place; "h1" is still waiting for a rating.
 */

const DAY_MS = 86_400_000;
const SAMPLE_MINUTES = 60;

export const sampleFeedbackLedger: FeedbackLedger = createFeedbackLedger((now) => {
  const at = new Date(now.getTime() - 5 * DAY_MS).toISOString();
  return [
    [
      'h2',
      {
        rating: 4,
        tags: ['clearExplanations', 'goodQuestions', 'startedLate'],
        comment: 'Chidi Okafor explained the viva format really well.',
        studyAgain: true,
        reported: false,
        createdAt: at,
        updatedAt: at,
      },
    ],
  ];
});

/** The sample History row with this id, as the feedback rules need it. */
export async function findSampleSession(sessionId: string): Promise<FeedbackSubject | null> {
  const { history, today } = useSessionsStore.getState();
  const row = history.find((entry) => entry.id === sessionId);
  if (!row || !hasPerson(row.partnerId)) return null;
  const date = isoOfLabel(row.date, today);
  if (!date) return null;
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const [hours = 0, minutes = 0] = row.start.split(':').map(Number);
  const starts = new Date(year, month - 1, day, hours, minutes);
  const length = row.minutes ?? SAMPLE_MINUTES;
  const ends = new Date(starts.getTime() + length * 60_000);
  const partner = personOf(row.partnerId);
  return {
    isCompleted: row.outcome === 'completed',
    hasPartners: true,
    endsAt: ends.toISOString(),
    session: {
      id: row.id,
      title: row.subject,
      subject: row.subject,
      startsAt: starts.toISOString(),
      endsAt: ends.toISOString(),
      minutes: length,
    },
    partners: [
      {
        id: partner.id,
        fullName: partner.name,
        firstName: partner.firstName,
        initials: partner.initials,
        avatarUrl: null,
      },
    ],
  };
}
