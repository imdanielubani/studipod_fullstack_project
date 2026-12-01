import { HttpException } from '@nestjs/common';

export interface ApiFieldError {
  readonly field: string;
  readonly issue: string;
}

export interface ApiExceptionOptions {
  readonly status: number;
  /** Stable, documented machine-readable code. Clients branch on it, never on `message`. */
  readonly code: string;
  readonly message: string;
  readonly details?: readonly ApiFieldError[];
  /** Structured, non-field context for the code (for example remaining attempts). */
  readonly meta?: Readonly<Record<string, unknown>>;
}

/**
 * The only exception application code throws for expected failures.
 * ApiExceptionFilter turns it into the standard error envelope
 * (docs/api/api-architecture.md#response-envelope).
 */
export class ApiException extends HttpException {
  readonly code: string;
  readonly details: readonly ApiFieldError[];
  readonly meta: Readonly<Record<string, unknown>> | undefined;

  constructor({ status, code, message, details = [], meta }: ApiExceptionOptions) {
    super(message, status);
    this.name = 'ApiException';
    this.code = code;
    this.details = details;
    this.meta = meta;
  }
}

/** Codes shared by every module. Feature modules define their own alongside. */
export const COMMON_ERROR_CODES = {
  validationFailed: 'VALIDATION_FAILED',
  notFound: 'NOT_FOUND',
  methodNotAllowed: 'METHOD_NOT_ALLOWED',
  payloadTooLarge: 'PAYLOAD_TOO_LARGE',
  unauthenticated: 'UNAUTHENTICATED',
  forbidden: 'FORBIDDEN',
  rateLimited: 'RATE_LIMITED',
  serviceUnavailable: 'SERVICE_UNAVAILABLE',
  badRequest: 'BAD_REQUEST',
  internalError: 'INTERNAL_ERROR',
} as const;
