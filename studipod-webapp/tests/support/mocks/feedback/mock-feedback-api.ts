import type { ApiSession } from '@/features/sessions/api/contract';
import { ApiError, COMMON_ERROR_CODES } from '@/lib/api/api-error';

import type { FeedbackLedger } from './feedback-ledger';
import {
  canEditGiven,
  closesAtOf,
  editableUntilOf,
  feedbackStatusOf,
  type FeedbackSubjectFacts,
} from './feedback-rules';
import {
  DEFAULT_FEEDBACK_OPTIONS,
  FEEDBACK_ERROR_CODES,
  FEEDBACK_REPORT_REASONS,
  FEEDBACK_TAGS,
  HTML_TAG_PATTERN,
  type FeedbackApi,
  type FeedbackInput,
  type FeedbackPartner,
  type FeedbackSessionInfo,
  type FeedbackState,
  type GivenFeedback,
} from '@/features/feedback/api/contract';

/**
 * In-memory Feedback API, answering the way studipod-backend does: the 7-day window, one
 * feedback per session, 24 hours to change it and one report. Tests only: it reads its
 * sessions from the mock Sessions API or a fixed list.
 */

/** A session as the feedback rules need it. */
export type FeedbackSubject = FeedbackSubjectFacts & {
  session: FeedbackSessionInfo;
  partners: FeedbackPartner[];
};

type MockFeedbackOptions = {
  /** The session with this id, or null when there is none. */
  findSession: (sessionId: string) => Promise<FeedbackSubject | null>;
  ledger: FeedbackLedger;
  now?: () => Date;
  /** How long each answer takes (a little, like the other mocks). */
  latencyMs?: number;
};

type FieldError = { field: string; issue: string };

function fail(
  status: number,
  code: string,
  message: string,
  fieldErrors: FieldError[] = [],
): never {
  throw new ApiError({ status, code, message, fieldErrors });
}

/** The checks the API's validation pipe makes, with its field names. */
export function validateFeedbackInput(
  input: FeedbackInput,
  partners: readonly FeedbackPartner[],
): FieldError[] {
  const errors: FieldError[] = [];
  const options = DEFAULT_FEEDBACK_OPTIONS;
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > options.ratingMax) {
    errors.push({ field: 'rating', issue: 'must be a whole number from 1 to 5' });
  }
  const tags = input.tags ?? [];
  if (
    tags.length > options.maxTags ||
    new Set(tags).size !== tags.length ||
    tags.some((tag) => !FEEDBACK_TAGS.includes(tag))
  ) {
    errors.push({ field: 'tags', issue: 'must be up to 5 different tags' });
  }
  const comment = input.comment?.trim() ?? '';
  if (comment.length > options.commentMax) {
    errors.push({ field: 'comment', issue: 'must be at most 1000 characters' });
  } else if (HTML_TAG_PATTERN.test(comment)) {
    errors.push({ field: 'comment', issue: 'must not contain HTML' });
  }
  const report = input.report;
  if (report) {
    if (!partners.some((partner) => partner.id === report.userId)) {
      errors.push({ field: 'report.userId', issue: 'must be someone in the session' });
    }
    if (!FEEDBACK_REPORT_REASONS.includes(report.reason)) {
      errors.push({ field: 'report.reason', issue: 'must be a known reason' });
    }
    if ((report.details?.length ?? 0) > options.reportDetailsMax) {
      errors.push({ field: 'report.details', issue: 'must be at most 500 characters' });
    }
  }
  return errors;
}

export function createMockFeedbackApi({
  findSession,
  ledger,
  now = () => new Date(),
  latencyMs = 300,
}: MockFeedbackOptions): FeedbackApi {
  const delay = <T>(work: () => Promise<T>): Promise<T> =>
    new Promise<void>((resolve) => {
      if (latencyMs > 0) setTimeout(resolve, latencyMs);
      else resolve();
    }).then(work);

  const subjectOf = async (sessionId: string): Promise<FeedbackSubject> => {
    const subject = await findSession(sessionId);
    if (!subject) fail(404, FEEDBACK_ERROR_CODES.sessionNotFound, 'Session not found.');
    return subject;
  };

  const stateOf = (subject: FeedbackSubject): FeedbackState => {
    const given = ledger.get(subject.session.id);
    const status = feedbackStatusOf(subject, given, now());
    const isAvailable = status !== 'unavailable';
    return {
      sessionId: subject.session.id,
      status,
      canGive: status === 'open',
      canEdit: status === 'given' && canEditGiven(given, now()),
      closesAt: isAvailable ? closesAtOf(subject.endsAt) : null,
      editableUntil: given ? editableUntilOf(given.createdAt) : null,
      session: { ...subject.session },
      partners: subject.partners.map((partner) => ({ ...partner })),
      feedback: given ?? null,
      options: structuredClone(DEFAULT_FEEDBACK_OPTIONS),
    };
  };

  const checkInput = (subject: FeedbackSubject, input: FeedbackInput) => {
    const errors = validateFeedbackInput(input, subject.partners);
    if (errors.length > 0) {
      fail(400, COMMON_ERROR_CODES.validationFailed, 'Validation failed.', errors);
    }
  };

  const toGiven = (
    input: FeedbackInput,
    previous: GivenFeedback | undefined,
    at: string,
  ): GivenFeedback => ({
    rating: input.rating,
    tags: [...(input.tags ?? [])],
    comment: input.comment?.trim() || null,
    studyAgain: input.studyAgain ?? null,
    reported: (previous?.reported ?? false) || input.report !== undefined,
    createdAt: previous?.createdAt ?? at,
    updatedAt: at,
  });

  return {
    get: (sessionId) => delay(async () => stateOf(await subjectOf(sessionId))),

    give: (sessionId, input) =>
      delay(async () => {
        const subject = await subjectOf(sessionId);
        const state = stateOf(subject);
        if (state.status === 'unavailable') {
          fail(409, FEEDBACK_ERROR_CODES.unavailable, 'Feedback is not available.');
        }
        if (state.status === 'given') {
          fail(409, FEEDBACK_ERROR_CODES.alreadyGiven, 'Feedback already given.');
        }
        if (state.status === 'closed') fail(409, FEEDBACK_ERROR_CODES.closed, 'Feedback closed.');
        checkInput(subject, input);
        ledger.set(sessionId, toGiven(input, undefined, now().toISOString()));
        return stateOf(subject);
      }),

    edit: (sessionId, input) =>
      delay(async () => {
        const subject = await subjectOf(sessionId);
        const state = stateOf(subject);
        if (state.status === 'unavailable') {
          fail(409, FEEDBACK_ERROR_CODES.unavailable, 'Feedback is not available.');
        }
        const previous = ledger.get(sessionId);
        if (!previous) fail(404, FEEDBACK_ERROR_CODES.notFound, 'No feedback to change.');
        if (!state.canEdit) {
          fail(409, FEEDBACK_ERROR_CODES.editClosed, 'Feedback can no longer be changed.');
        }
        if (input.report && previous.reported) {
          fail(409, FEEDBACK_ERROR_CODES.alreadyReported, 'Already reported.');
        }
        checkInput(subject, input);
        ledger.set(sessionId, toGiven(input, previous, now().toISOString()));
        return stateOf(subject);
      }),
  };
}

/** A session from the mock Sessions API as the feedback rules need it. */
export function subjectOfSession(session: ApiSession): FeedbackSubject {
  const tookPart = session.participants.filter(
    (entry) => entry.response === 'accepted' && entry.noShowAt === null,
  );
  return {
    isCompleted: session.status === 'completed',
    hasPartners: tookPart.length > 0,
    endsAt: session.endsAt,
    session: {
      id: session.id,
      title: session.title,
      subject: session.subject,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      minutes: session.minutes,
    },
    partners: tookPart.map((entry) => ({
      id: entry.id,
      fullName: entry.fullName,
      firstName: entry.firstName,
      initials: entry.initials,
      avatarUrl: entry.avatarUrl,
    })),
  };
}
