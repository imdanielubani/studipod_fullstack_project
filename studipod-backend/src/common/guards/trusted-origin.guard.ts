import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { FastifyRequest } from 'fastify';
import { appConfig } from '../../config/app.config';
import { ApiException, COMMON_ERROR_CODES } from '../exceptions/api.exception';

/**
 * CSRF protection for endpoints authenticated by a cookie (refresh, sign-out).
 *
 * The request must come from an allowlisted Origin and carry the X-Request-Id
 * header. A custom header cannot be sent cross-site without a CORS preflight,
 * and CORS only approves allowlisted origins.
 */
@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(@Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const origin = request.headers.origin;
    const hasRequestId = typeof request.headers['x-request-id'] === 'string';
    if (origin && hasRequestId && this.app.cors.allowedOrigins.includes(origin)) {
      return true;
    }
    throw new ApiException({
      status: HttpStatus.FORBIDDEN,
      code: COMMON_ERROR_CODES.forbidden,
      message: 'This request must come from the admin dashboard.',
    });
  }
}
