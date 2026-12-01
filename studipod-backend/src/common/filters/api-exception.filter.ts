import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES, type ApiFieldError } from '../exceptions/api.exception';

interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: readonly ApiFieldError[];
    meta?: Readonly<Record<string, unknown>>;
    requestId: string;
  };
}

interface NormalisedError {
  status: number;
  code: string;
  message: string;
  details: readonly ApiFieldError[];
  meta: Readonly<Record<string, unknown>> | undefined;
}

const CODE_BY_STATUS: Readonly<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: COMMON_ERROR_CODES.badRequest,
  [HttpStatus.UNAUTHORIZED]: COMMON_ERROR_CODES.unauthenticated,
  [HttpStatus.FORBIDDEN]: COMMON_ERROR_CODES.forbidden,
  [HttpStatus.NOT_FOUND]: COMMON_ERROR_CODES.notFound,
  [HttpStatus.METHOD_NOT_ALLOWED]: COMMON_ERROR_CODES.methodNotAllowed,
  [HttpStatus.PAYLOAD_TOO_LARGE]: COMMON_ERROR_CODES.payloadTooLarge,
  [HttpStatus.TOO_MANY_REQUESTS]: COMMON_ERROR_CODES.rateLimited,
};

const MESSAGE_BY_CODE: Readonly<Record<string, string>> = {
  [COMMON_ERROR_CODES.badRequest]: 'The request could not be processed.',
  [COMMON_ERROR_CODES.unauthenticated]: 'Sign in to continue.',
  [COMMON_ERROR_CODES.forbidden]: 'You do not have permission to do this.',
  [COMMON_ERROR_CODES.notFound]: 'The requested resource was not found.',
  [COMMON_ERROR_CODES.methodNotAllowed]: 'This method is not allowed here.',
  [COMMON_ERROR_CODES.payloadTooLarge]: 'The request body is too large.',
  [COMMON_ERROR_CODES.rateLimited]: 'Too many requests. Try again shortly.',
};

/**
 * Converts every exception into the standard error envelope.
 * 5xx responses never include stack traces, SQL or vendor error text.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    const error = this.normalise(exception);

    if (error.status >= 500) {
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url} (request ${request.id})`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ErrorBody = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details.length > 0 ? { details: error.details } : {}),
        ...(error.meta ? { meta: error.meta } : {}),
        requestId: request.id,
      },
    };
    void reply.status(error.status).send(body);
  }

  private normalise(exception: unknown): NormalisedError {
    if (exception instanceof ApiException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        details: exception.details,
        meta: exception.meta,
      };
    }
    if (exception instanceof ThrottlerException) {
      return this.fromStatus(HttpStatus.TOO_MANY_REQUESTS);
    }
    if (exception instanceof HttpException) {
      return this.fromStatus(exception.getStatus());
    }
    // Fastify errors (malformed JSON, oversized body) carry a 4xx statusCode.
    const statusCode = readStatusCode(exception);
    if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
      return this.fromStatus(statusCode);
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: COMMON_ERROR_CODES.internalError,
      message: 'Something went wrong. Try again later.',
      details: [],
      meta: undefined,
    };
  }

  private fromStatus(status: number): NormalisedError {
    const code = CODE_BY_STATUS[status] ?? COMMON_ERROR_CODES.badRequest;
    return {
      status,
      code,
      message: MESSAGE_BY_CODE[code] ?? 'The request could not be processed.',
      details: [],
      meta: undefined,
    };
  }
}

function readStatusCode(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null || !('statusCode' in exception)) {
    return undefined;
  }
  const { statusCode } = exception;
  return typeof statusCode === 'number' ? statusCode : undefined;
}
