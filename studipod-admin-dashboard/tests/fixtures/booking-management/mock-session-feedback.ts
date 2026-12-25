import type {
  AdminPerson,
  AdminSessionDetail,
  FeedbackTag,
  SessionFeedback,
} from '@/features/booking-management/api/contract';

/**
 * Sample session feedback for the development bookings API. Each person who took part in
 * a completed session can rate it once; the comment is private to StudiPod.
 */
const MINUTE_MS = 60_000;

type Sample = {
  rating: number;
  tags: FeedbackTag[];
  comment: string | null;
  studyAgain: boolean | null;
  reported?: boolean;
  /** Minutes after the session ended. */
  after: number;
  /** Minutes after that when they changed it, if they did. */
  editedAfter?: number;
};

/** Feedback by completed session title, then by the author's full name. */
const SAMPLES: Record<string, Record<string, Sample>> = {
  'Pharmacology practice': {
    'Sarah Okafor': {
      rating: 5,
      tags: ['wellPrepared', 'clearExplanations', 'onTime'],
      comment:
        'Chidi Nwosu had flashcards ready for every drug class.\nWe got through twice as much as I do alone.',
      studyAgain: true,
      after: 18,
    },
    'Chidi Nwosu': {
      rating: 4,
      tags: ['goodQuestions', 'focused'],
      comment: null,
      studyAgain: true,
      after: 40,
    },
  },
  'Cardiac physiology': {
    'Amara Obi': {
      rating: 4,
      tags: ['encouraging', 'clearExplanations', 'startedLate'],
      comment: 'Started about ten minutes late, but Grace Adeyemi made up for it.',
      studyAgain: true,
      after: 25,
      editedAfter: 90,
    },
  },
  'Pain management': {
    'Emily Watson': {
      rating: 5,
      tags: ['wellPrepared', 'focused', 'onTime'],
      comment: null,
      studyAgain: true,
      after: 16,
    },
    'Amara Obi': {
      rating: 3,
      tags: ['offTopic'],
      comment: 'Useful in the end, but we spent the first half talking about rotas.',
      studyAgain: null,
      after: 120,
    },
  },
  'Paediatric physiology': {
    'Rahul Mehta': {
      rating: 4,
      tags: ['goodQuestions', 'encouraging'],
      comment: null,
      studyAgain: true,
      after: 30,
    },
  },
  'Clinical scenarios': {
    'Fatima Bello': {
      rating: 2,
      tags: ['unprepared', 'connectionProblems'],
      comment:
        'The call dropped three times and they hadn’t looked at the stations we agreed on. I reported it as well.',
      studyAgain: false,
      reported: true,
      after: 20,
    },
    'Chiamaka Eze': {
      rating: 3,
      tags: ['connectionProblems'],
      comment: null,
      studyAgain: true,
      after: 55,
    },
  },
  'Vascular surgery': {
    'Chidi Nwosu': {
      rating: 5,
      tags: ['clearExplanations', 'wellPrepared', 'encouraging'],
      comment: 'Emily Watson is a brilliant teacher. Booking again next week.',
      studyAgain: true,
      after: 17,
    },
    'Emily Watson': {
      rating: 5,
      tags: ['goodQuestions', 'onTime'],
      comment: null,
      studyAgain: true,
      after: 22,
    },
  },
  'Trauma cases': {
    'Emily Watson': {
      rating: 4,
      tags: ['focused'],
      comment: null,
      studyAgain: null,
      after: 35,
    },
  },
};

/** "s***@outlook.com", as the backend masks emails in feedback. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

const later = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * MINUTE_MS).toISOString();

/** Feedback for one session: none unless it was completed. */
export function feedbackFor(session: AdminSessionDetail): SessionFeedback[] {
  if (session.status !== 'completed') return [];
  const byAuthor = SAMPLES[session.title] ?? {};
  return session.participants.flatMap((person: AdminPerson, index) => {
    const sample = byAuthor[person.fullName];
    if (!sample) return [];
    const createdAt = later(session.endsAt, sample.after);
    return [
      {
        id: `fbk_${session.id.slice(4)}_${index + 1}`,
        author: {
          id: person.id,
          fullName: person.fullName,
          email: maskEmail(person.email),
          avatarUrl: person.avatarUrl,
        },
        rating: sample.rating,
        tags: [...sample.tags],
        comment: sample.comment,
        studyAgain: sample.studyAgain,
        reported: sample.reported ?? false,
        createdAt,
        updatedAt: sample.editedAfter ? later(createdAt, sample.editedAfter) : createdAt,
      },
    ];
  });
}

/** Feedback totals for a candidate's Sessions tab. */
export function feedbackTotals(
  sessions: ReadonlyArray<AdminSessionDetail>,
  userId: string,
): { feedbackReceived: number; averageRating: number | null; feedbackGiven: number } {
  const theirs = sessions.filter((s) => s.participants.some((p) => p.id === userId));
  const received = theirs.flatMap((s) => s.feedback.filter((f) => f.author.id !== userId));
  const given = theirs.flatMap((s) => s.feedback.filter((f) => f.author.id === userId));
  const sum = received.reduce((total, f) => total + f.rating, 0);
  return {
    feedbackReceived: received.length,
    averageRating: received.length ? Math.round((sum / received.length) * 10) / 10 : null,
    feedbackGiven: given.length,
  };
}
