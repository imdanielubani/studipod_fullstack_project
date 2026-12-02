import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';

export const ADMIN_CATALOGUE_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, malformed or not allowed.',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Sign in again.',
    when: 'No valid admin access token.',
  },
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing exams.view (reading) or exams.manage (changes). `meta.required` lists them.',
    meta: { required: ['exams.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'That exam doesn’t exist.',
    when: 'Unknown id or country code.',
  },
  duplicate: {
    status: HttpStatus.CONFLICT,
    code: 'CATALOGUE_DUPLICATE',
    message: 'Final FRCA is already in the list for United Kingdom.',
    when: 'The name (or language code) is already used. `meta.field` names it.',
    meta: { field: 'name' },
  },
  inUse: {
    status: HttpStatus.CONFLICT,
    code: 'CATALOGUE_IN_USE',
    message: '1,284 candidates have chosen Final FRCA. Hide it instead.',
    when: 'Can’t delete while candidates use it (`meta.candidates`), or a group still has professions (`meta.professions`).',
    meta: { candidates: 1284 },
  },
  invalid: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'CATALOGUE_INVALID',
    message: 'Choose a country from the list.',
    when: 'Unknown country, group, time zone or item, or a reorder that doesn’t list every level once. `details[0]` names the field.',
  },
  resolved: {
    status: HttpStatus.CONFLICT,
    code: 'REQUEST_ALREADY_RESOLVED',
    message: 'This request was already dealt with.',
    when: 'The request was already added, matched or declined. `meta.status` says which.',
    meta: { status: 'added' },
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this client.',
  },
} as const satisfies Record<string, DocumentedError>;
