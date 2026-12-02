import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';

export const ADMIN_CATALOGUE_ERROR_CODES = {
  duplicate: 'CATALOGUE_DUPLICATE',
  inUse: 'CATALOGUE_IN_USE',
  invalid: 'CATALOGUE_INVALID',
  alreadyResolved: 'REQUEST_ALREADY_RESOLVED',
} as const;
const CODES = ADMIN_CATALOGUE_ERROR_CODES;

export const catalogueNotFound = (what: string): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: `That ${what} doesn’t exist.`,
  });

/** The name (or code) is already used. `meta.field` names it. */
export const catalogueDuplicate = (field: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.duplicate,
    message,
    meta: { field },
    details: [{ field, issue: 'duplicate' }],
  });

/** Can't delete while candidates (or professions) use it; hide it instead. */
export const catalogueInUse = (message: string, meta: Record<string, number>): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.inUse, message, meta });

/** Well formed but not allowed: unknown country, time zone or group. */
export const catalogueInvalid = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.invalid,
    message,
    details: [{ field, issue }],
  });

export const requestAlreadyResolved = (status: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyResolved,
    message: 'This request was already dealt with.',
    meta: { status },
  });
