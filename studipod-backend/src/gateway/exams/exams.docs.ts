import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';
import { EXAMS_ERROR_CODES, MAX_MY_EXAMS } from './exams.constants';

// Errors of the Exam directory and My exams endpoints, for the OpenAPI document.

export const EXAMS_DOC_ERRORS = {
  validation: ONBOARDING_DOC_ERRORS.validation,
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notListed: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'This exam isn’t listed.',
    when: 'No listed exam has this id (hidden exams are found only by candidates who have them).',
  },
  notMine: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'This exam isn’t in your exams.',
    when: 'The exam is not in the candidate’s exams.',
  },
  limit: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: EXAMS_ERROR_CODES.limit,
    message: `You can prepare for up to ${MAX_MY_EXAMS} exams. Remove one to add another.`,
    when: `The candidate already has ${MAX_MY_EXAMS} exams. \`meta.limit\` gives the number.`,
    meta: { limit: MAX_MY_EXAMS },
  },
  lastExam: {
    status: HttpStatus.CONFLICT,
    code: EXAMS_ERROR_CODES.lastExam,
    message: 'You need at least one exam. Add another before removing this one.',
    when: 'Removing the only exam.',
  },
} as const satisfies Record<string, DocumentedError>;
