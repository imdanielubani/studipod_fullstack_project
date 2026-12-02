import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';

const BASE = 'http://api.test/api/v1';
const schema = z.object({ ok: z.boolean() });

function respond(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
  );
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.catch((caught: unknown) => caught);
  if (!(error instanceof ApiError)) throw new Error('expected an ApiError');
  return error;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('sends cookies and a request ID, and returns the validated data', async () => {
    respond(200, { data: { ok: true } });

    await expect(apiRequest(BASE, '/auth/refresh', { method: 'POST', schema })).resolves.toEqual({
      ok: true,
    });

    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe(`${BASE}/auth/refresh`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect((init?.headers as Record<string, string>)['X-Request-Id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('turns the error envelope into an ApiError with its code', async () => {
    respond(401, {
      error: { code: 'UNAUTHENTICATED', message: 'Your session has ended.', requestId: 'r1' },
    });

    const error = await failure(apiRequest(BASE, '/auth/refresh', { schema }));
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED', requestId: 'r1' });
    expect(error.isRetryable).toBe(false);
  });

  it('refuses a success response that does not match the schema', async () => {
    respond(200, { data: { ok: 'yes' } });
    const error = await failure(apiRequest(BASE, '/x', { schema }));
    expect(error.code).toBe('INVALID_RESPONSE');
  });

  it('reports a server error without an envelope as retryable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 }))),
    );
    const error = await failure(apiRequest(BASE, '/x', { schema }));
    expect(error).toMatchObject({ status: 502, code: 'INVALID_RESPONSE' });
    expect(error.isRetryable).toBe(true);
  });

  it('reports no connection as a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    const error = await failure(apiRequest(BASE, '/x', { schema }));
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('reports a request with no answer in time as a timeout', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_: unknown, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );
    const error = await failure(apiRequest(BASE, '/x', { schema, timeoutMs: 5 }));
    expect(error).toMatchObject({ status: 0, code: 'REQUEST_TIMEOUT' });
  });

  it('passes the caller’s own abort through unchanged', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_: unknown, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );
    const request = apiRequest(BASE, '/x', { schema, signal: controller.signal });
    controller.abort();
    await expect(request).rejects.not.toBeInstanceOf(ApiError);
  });
});
