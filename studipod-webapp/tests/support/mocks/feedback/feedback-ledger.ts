import type { GivenFeedback } from '@/features/feedback/api/contract';

/**
 * Feedback given in the mock and sample APIs, by session id. The mock Sessions API reads
 * the same ledger, so a rating given on the feedback page shows in History.
 */
export type FeedbackLedger = {
  get(sessionId: string): GivenFeedback | undefined;
  set(sessionId: string, feedback: GivenFeedback): void;
  /** Empties the ledger; the seed is written again on the next read. */
  reset(): void;
};

export type LedgerSeed = (now: Date) => ReadonlyArray<readonly [string, GivenFeedback]>;

export function createFeedbackLedger(seed?: LedgerSeed, now: () => Date = () => new Date()) {
  const entries = new Map<string, GivenFeedback>();
  let isSeeded = false;
  const ready = () => {
    if (isSeeded) return;
    isSeeded = true;
    for (const [id, feedback] of seed?.(now()) ?? []) entries.set(id, feedback);
  };
  const ledger: FeedbackLedger = {
    get: (sessionId) => {
      ready();
      const found = entries.get(sessionId);
      return found ? structuredClone(found) : undefined;
    },
    set: (sessionId, feedback) => {
      ready();
      entries.set(sessionId, structuredClone(feedback));
    },
    reset: () => {
      entries.clear();
      isSeeded = false;
    },
  };
  return ledger;
}

const HOUR_MS = 3_600_000;

/**
 * The mock account's feedback: "h2" (Exam practice with Chidi Okafor, six days ago) was rated
 * two hours ago, so it can still be changed.
 */
const mockSeed: LedgerSeed = (now) => {
  const at = new Date(now.getTime() - 2 * HOUR_MS).toISOString();
  return [
    [
      'h2',
      {
        rating: 4,
        tags: ['clearExplanations', 'goodQuestions', 'startedLate'],
        comment: null,
        studyAgain: true,
        reported: false,
        createdAt: at,
        updatedAt: at,
      },
    ],
  ];
};

let mockLedger: FeedbackLedger | null = null;

/** The ledger shared by the mock Sessions and Feedback APIs (one per page load). */
export function mockFeedbackLedger(): FeedbackLedger {
  mockLedger ??= createFeedbackLedger(mockSeed);
  return mockLedger;
}

/** A fresh ledger with the mock account's seed (tests). */
export function createMockFeedbackLedger(now?: () => Date): FeedbackLedger {
  return createFeedbackLedger(mockSeed, now);
}
