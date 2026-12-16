import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { SESSIONS_ERROR_CODES as CODES } from '../../modules/bookings/bookings.constants';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Sessions endpoints, for the OpenAPI document.

export const SESSIONS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing or not allowed: the exam is not one of the candidate’s, the length or visibility is not offered, too many people, a time in the past. `details[]` names the field.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this session.',
    when: 'No session with this id that the candidate takes part in.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This session can’t be changed that way now.',
    when: 'The session has moved on: already answered, started, finished, cancelled or expired.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You can’t do this for this session.',
    when: 'The candidate’s part in the session doesn’t allow it (only the organiser can withdraw; invitees must be partners and not blocked; a no-show is marked on someone else).',
  },
  weeklyLimit: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.weeklyLimit,
    message: 'You’ve reached this week’s session limit.',
    when: 'The candidate proposed as many sessions in the last 7 days as Booking settings allow. `meta` holds `used`, `limit` and `resetsAt`.',
    meta: { used: 10, limit: 10, resetsAt: '2026-12-19T10:00:00.000Z' },
  },
  restricted: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.restricted,
    message: 'You can’t book new sessions for now.',
    when: 'An administrator restricted booking for this candidate. `meta.until` says when it ends.',
    meta: { until: '2026-12-26T10:00:00.000Z' },
  },
  tooEarly: {
    status: HttpStatus.CONFLICT,
    code: CODES.tooEarly,
    message: 'You can mark a no-show a little after the start.',
    when: 'Before the start plus the no-show delay. `meta.opensAt` says when it becomes possible.',
    meta: { opensAt: '2026-12-12T19:10:00.000Z' },
  },
  roomClosed: {
    status: HttpStatus.CONFLICT,
    code: CODES.roomClosed,
    message: 'The room isn’t open for this session now.',
    when: 'The session isn’t booked (still a request, cancelled or over), Join hasn’t opened yet, or it has ended. `meta.opensAt` says when Join opens.',
    meta: { opensAt: '2026-12-12T18:50:00.000Z' },
  },
  alreadyDisputed: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyDisputed,
    message: 'You’ve already disputed this no-show.',
    when: 'A dispute for this no-show exists.',
  },
} as const satisfies Record<string, DocumentedError>;
