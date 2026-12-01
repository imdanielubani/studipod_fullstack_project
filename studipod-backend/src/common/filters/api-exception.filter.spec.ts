import { type ArgumentsHost, HttpStatus, Logger, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ApiException } from '../exceptions/api.exception';
import { ApiExceptionFilter } from './api-exception.filter';

interface Captured {
  status?: number;
  body?: { error: Record<string, unknown> };
}

function host(captured: Captured): ArgumentsHost {
  const reply = {
    status(code: number) {
      captured.status = code;
      return reply;
    },
    send(body: Captured['body']) {
      captured.body = body;
      return reply;
    },
  };
  return {
    switchToHttp: () => ({
      getRequest: () => ({ id: 'req-42', method: 'POST', url: '/x' }),
      getResponse: () => reply,
    }),
  } as unknown as ArgumentsHost;
}

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('renders ApiException with code, details, meta and the request ID', () => {
    const captured: Captured = {};
    filter.catch(
      new ApiException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'INVALID_CREDENTIALS',
        message: 'Incorrect email or password.',
        details: [{ field: 'email', issue: 'isEmail' }],
        meta: { attemptsRemaining: 2 },
      }),
      host(captured),
    );
    expect(captured.status).toBe(401);
    expect(captured.body).toEqual({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Incorrect email or password.',
        details: [{ field: 'email', issue: 'isEmail' }],
        meta: { attemptsRemaining: 2 },
        requestId: 'req-42',
      },
    });
  });

  it('maps rate limiting to RATE_LIMITED and framework errors to generic codes', () => {
    const limited: Captured = {};
    filter.catch(new ThrottlerException(), host(limited));
    expect(limited.status).toBe(429);
    expect(limited.body?.error.code).toBe('RATE_LIMITED');

    const missing: Captured = {};
    filter.catch(new NotFoundException('Cannot POST /secret-route'), host(missing));
    expect(missing.body?.error).toEqual({
      code: 'NOT_FOUND',
      message: 'The requested resource was not found.',
      requestId: 'req-42',
    });
  });

  it('keeps Fastify 4xx errors as client errors', () => {
    const captured: Captured = {};
    filter.catch(
      Object.assign(new Error('Body is too large'), { statusCode: 413 }),
      host(captured),
    );
    expect(captured.status).toBe(413);
    expect(captured.body?.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('never leaks internal error details', () => {
    const captured: Captured = {};
    filter.catch(new Error('connection to db at 10.0.0.5 failed'), host(captured));
    expect(captured.status).toBe(500);
    expect(captured.body?.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Try again later.',
      requestId: 'req-42',
    });
  });
});
