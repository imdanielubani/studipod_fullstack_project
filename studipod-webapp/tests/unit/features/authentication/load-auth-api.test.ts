import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'false');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function refreshOutcome(): Promise<unknown> {
  const { loadAuthApi } = await import('@/features/authentication/api');
  const api = await loadAuthApi();
  return api.refresh().catch((error: unknown) => error);
}

describe('loadAuthApi', () => {
  it('calls the backend refresh route when an API URL is configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3000/api/v1/');
    const fetch = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'x' } }), {
          status: 401,
        }),
      ),
    );
    vi.stubGlobal('fetch', fetch);

    expect(await refreshOutcome()).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/v1/auth/refresh',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
  });

  it.each([
    ['no API URL', ''],
    ['a malformed API URL', 'not a url'],
  ])('reports authentication as unavailable with %s', async (_, url) => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', url);
    expect(await refreshOutcome()).toMatchObject({ code: 'AUTH_UNAVAILABLE' });
  });
});
