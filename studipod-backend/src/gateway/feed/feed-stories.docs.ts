import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import {
  FEED_CANDIDATE_ERROR_CODES as CODES,
  FEED_STORY_RULES as RULES,
} from '../../modules/feed/feed.constants';
import { FEED_DOC_ERRORS } from './feed.docs';

// Errors of the story endpoints, for the OpenAPI document.

export const FEED_STORY_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: `An upload id that isn’t a UUID, words over ${RULES.textMax} characters, or a cursor we didn’t give out. \`details[]\` names the field.`,
  },
  unauthenticated: FEED_DOC_ERRORS.unauthenticated,
  rateLimited: FEED_DOC_ERRORS.rateLimited,
  emailNotVerified: FEED_DOC_ERRORS.emailNotVerified,
  postingPaused: FEED_DOC_ERRORS.postingPaused,
  uploadNotFound: FEED_DOC_ERRORS.uploadNotFound,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'This story isn’t available.',
    when: 'No such story or person, or the candidate can’t see it: stories are for study partners only, never across a block either way, and not once they run out (24 hours), are deleted or removed by an administrator. Viewers and deleting: only the candidate’s own story.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You can’t report your own story.',
    when: 'Reporting your own story.',
  },
  videoTooLong: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.videoTooLong,
    message: `Videos in a story can be up to ${RULES.videoMaxSeconds} seconds long. Choose a shorter one.`,
    when: `A video longer than ${RULES.videoMaxSeconds} seconds.`,
    meta: { maxSeconds: RULES.videoMaxSeconds },
  },
  tooManyStories: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.tooManyStories,
    message: `You can share up to ${RULES.maxPerDay} stories a day. Try again later.`,
    when: `The candidate shared ${RULES.maxPerDay} stories in the last 24 hours (deleted ones count too). \`meta.max\` is the limit.`,
    meta: { max: RULES.maxPerDay },
  },
} as const satisfies Record<string, DocumentedError>;
