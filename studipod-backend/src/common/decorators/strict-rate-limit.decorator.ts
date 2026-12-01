import { type CustomDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';

const STRICT_RATE_LIMIT = 'studipod:strict-rate-limit';

/**
 * Applies RATE_LIMIT_AUTH_MAX instead of RATE_LIMIT_MAX (per client IP) to a
 * controller or route. Used on authentication endpoints.
 */
export const StrictRateLimit = (): CustomDecorator => SetMetadata(STRICT_RATE_LIMIT, true);

export function usesStrictRateLimit(context: ExecutionContext): boolean {
  const targets = [context.getHandler(), context.getClass()];
  return targets.some((target) => Reflect.getMetadata(STRICT_RATE_LIMIT, target) === true);
}
