import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { FEEDBACK_ERROR_CODES as CODES } from '../../modules/feedback/feedback.constants';
import { SESSIONS_DOC_ERRORS } from '../sessions/sessions.docs';

// Errors of the webapp session feedback endpoints, for the OpenAPI document.

export const FEEDBACK_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'The rating is not a whole number from 1 to 5, a tag is unknown or repeated, more than 5 tags, the comment is over 1000 characters or contains HTML, or the reported person did not take part in the session. `details[]` names the field.',
  },
  unauthenticated: SESSIONS_DOC_ERRORS.unauthenticated,
  rateLimited: SESSIONS_DOC_ERRORS.rateLimited,
  sessionNotFound: SESSIONS_DOC_ERRORS.notFound,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'You haven’t given feedback on this session yet.',
    when: 'Editing feedback that was never given.',
  },
  unavailable: {
    status: HttpStatus.CONFLICT,
    code: CODES.unavailable,
    message: 'You can give feedback once a session you took part in has finished.',
    when: 'The session has not finished (or was cancelled, declined or expired), the candidate did not take part (declined, left, or an upheld no-show), or nobody else took part.',
  },
  closed: {
    status: HttpStatus.CONFLICT,
    code: CODES.closed,
    message: 'Feedback for this session has closed.',
    when: 'More than 7 days have passed since the session ended. `meta.closedAt` says when it closed.',
    meta: { closedAt: '2026-12-23T20:00:00.000Z' },
  },
  alreadyGiven: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyGiven,
    message: 'You’ve already given feedback on this session.',
    when: 'Feedback is given once per person per session; change it with PUT within 24 hours.',
  },
  editClosed: {
    status: HttpStatus.CONFLICT,
    code: CODES.editClosed,
    message: 'Feedback can only be changed for 24 hours.',
    when: 'More than 24 hours since the feedback was first given. `meta.editableUntil` says when it locked.',
    meta: { editableUntil: '2026-12-17T20:30:00.000Z' },
  },
  alreadyReported: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyReported,
    message: 'You’ve already reported a problem with this session.',
    when: 'A report was already filed from this feedback. One per feedback.',
  },
} as const satisfies Record<string, DocumentedError>;
