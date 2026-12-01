import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ApiException } from '../../common/exceptions/api.exception';
import type { PrismaService } from '../../database/prisma.service';
import { HealthService, probe } from './health.service';

function service(database: () => Promise<unknown>, valkey: () => Promise<unknown>): HealthService {
  return new HealthService(
    { $queryRaw: database } as unknown as PrismaService,
    { ping: valkey } as unknown as Redis,
  );
}

describe('health', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('reports a check as down when it fails or takes too long', async () => {
    await expect(probe(() => Promise.resolve(1), 50)).resolves.toBe('up');
    await expect(probe(() => Promise.reject(new Error('refused')), 50)).resolves.toBe('down');
    await expect(probe(() => new Promise(() => undefined), 20)).resolves.toBe('down');
  });

  it('is live without touching dependencies', () => {
    const never = jest.fn();
    expect(service(never, never).live()).toEqual({ status: 'ok' });
    expect(never).not.toHaveBeenCalled();
  });

  it('is ready when PostgreSQL and Valkey both answer', async () => {
    const ready = await service(
      () => Promise.resolve([{ '?column?': 1 }]),
      () => Promise.resolve('PONG'),
    ).ready();
    expect(ready).toEqual({ status: 'ok', checks: { database: 'up', valkey: 'up' } });
  });

  it('answers 503 SERVICE_UNAVAILABLE naming the failed dependency, without details', async () => {
    const error = await service(
      () => Promise.resolve([]),
      () => Promise.reject(new Error('ECONNREFUSED 10.0.0.5:6379')),
    )
      .ready()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiException);
    const apiError = error as ApiException;
    expect(apiError.getStatus()).toBe(503);
    expect(apiError.code).toBe('SERVICE_UNAVAILABLE');
    expect(apiError.meta).toEqual({ checks: { database: 'up', valkey: 'down' } });
    expect(JSON.stringify(apiError.meta)).not.toContain('10.0.0.5');
  });
});
