import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../database/prisma.service';
import { REDIS_CLIENT } from '../../shared/redis/redis.module';

export type DependencyStatus = 'up' | 'down';

export interface LivenessView {
  readonly status: 'ok';
}

export interface ReadinessView {
  readonly status: 'ok';
  readonly checks: { readonly database: DependencyStatus; readonly valkey: DependencyStatus };
}

/** Each dependency must answer within this time for the API to count as ready. */
export const READINESS_TIMEOUT_MS = 2000;

/** Resolves to "up" if the check finishes in time, "down" otherwise. Never throws. */
export async function probe(
  check: () => Promise<unknown>,
  timeoutMs: number,
): Promise<DependencyStatus> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<'down'>((resolve) => {
    timer = setTimeout(() => resolve('down'), timeoutMs);
  });
  try {
    return await Promise.race([check().then((): DependencyStatus => 'up'), timeout]);
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  live(): LivenessView {
    return { status: 'ok' };
  }

  /** PostgreSQL and Valkey both answer; otherwise 503 SERVICE_UNAVAILABLE with which one failed. */
  async ready(): Promise<ReadinessView> {
    const [database, valkey] = await Promise.all([
      probe(() => this.prisma.$queryRaw`SELECT 1`, READINESS_TIMEOUT_MS),
      probe(() => this.redis.ping(), READINESS_TIMEOUT_MS),
    ]);
    const checks = { database, valkey };
    if (database === 'up' && valkey === 'up') return { status: 'ok', checks };

    this.logger.warn(`Not ready: database=${database} valkey=${valkey}`);
    throw new ApiException({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      code: COMMON_ERROR_CODES.serviceUnavailable,
      message: 'The service is temporarily unavailable.',
      meta: { checks },
    });
  }
}
