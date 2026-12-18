import { HttpStatus, ValidationPipe, type ValidationError } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES, type ApiFieldError } from '../exceptions/api.exception';

function flatten(errors: readonly ValidationError[], parent = ''): ApiFieldError[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.keys(error.constraints ?? {}).map((issue) => ({ field, issue }));
    return [...own, ...flatten(error.children ?? [], field)];
  });
}

/** The class-validator options every request body is checked with. */
export const VALIDATION_OPTIONS = {
  whitelist: true,
  forbidNonWhitelisted: true,
  stopAtFirstError: true,
} as const;

/** VALIDATION_FAILED with one entry per field and rule. */
export function validationFailed(errors: readonly ValidationError[]): ApiException {
  return new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Some fields are missing or invalid.',
    details: flatten(errors),
  });
}

/**
 * Global validation: strips unknown properties, rejects requests that send them,
 * and reports problems as VALIDATION_FAILED with one entry per field and rule.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    ...VALIDATION_OPTIONS,
    transform: true,
    exceptionFactory: (errors) => validationFailed(errors),
  });
}
