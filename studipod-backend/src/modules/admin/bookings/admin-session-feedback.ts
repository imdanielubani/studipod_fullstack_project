import type { PrismaService } from '../../../database/prisma.service';
import { FEEDBACK_TAGS, type FeedbackTag } from '../../feedback/feedback.constants';
import { orderedTags } from '../../feedback/feedback-rules';
import { adminPerson, type AdminPerson, type AdminViewContext } from './admin-booking-views';

// Session feedback in admin Bookings: every participant's feedback on a session (comments
// included: they are private to StudiPod, not to administrators) and a candidate's totals.

export interface AdminSessionFeedback {
  readonly id: string;
  readonly author: AdminPerson;
  readonly rating: number;
  readonly tags: readonly FeedbackTag[];
  readonly comment: string | null;
  readonly studyAgain: boolean | null;
  readonly reported: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FeedbackTotals {
  /** Feedback others gave on sessions this candidate took part in. */
  readonly feedbackReceived: number;
  /** Their average, one decimal; null when there is none. */
  readonly averageRating: number | null;
  readonly feedbackGiven: number;
}

const PERSON = { id: true, firstName: true, lastName: true, email: true, photoKey: true } as const;

/** Everyone's feedback on one session, oldest first. */
export async function sessionFeedbackFor(
  prisma: PrismaService,
  sessionId: string,
  ctx: AdminViewContext,
): Promise<AdminSessionFeedback[]> {
  const rows = await prisma.sessionFeedback.findMany({
    where: { sessionId },
    include: { user: { select: PERSON } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return rows.map((row) => ({
    id: row.id,
    author: adminPerson(row.user, ctx),
    rating: row.rating,
    tags: orderedTags(row.tags as FeedbackTag[], FEEDBACK_TAGS),
    comment: row.comment,
    studyAgain: row.studyAgain,
    reported: row.reportedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** Ratings received (from others, on sessions they kept their seat in) and feedback given. */
export async function feedbackTotalsOf(
  prisma: PrismaService,
  userId: string,
): Promise<FeedbackTotals> {
  const [received, given] = await Promise.all([
    prisma.sessionFeedback.aggregate({
      where: {
        userId: { not: userId },
        session: {
          participants: {
            some: {
              userId,
              response: 'ACCEPTED',
              leftAt: null,
              OR: [{ noShowAt: null }, { noShowReversedAt: { not: null } }],
            },
          },
        },
      },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.sessionFeedback.count({ where: { userId } }),
  ]);
  const average = received._avg.rating;
  return {
    feedbackReceived: received._count._all,
    averageRating: average === null ? null : Math.round(average * 10) / 10,
    feedbackGiven: given,
  };
}
