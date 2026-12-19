import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHttpAccountApi } from '@/features/settings/api/account/http-account-api';
import { useSessionStore } from '@/stores/session-store';

const BASE = 'http://api.test/api/v1';
const NOW = '2026-12-15T10:00:00.000Z';
const CANDIDATE = {
  id: '01937a1e-0000-7000-8000-000000000001',
  email: 'amara.okafor@example.com',
  firstName: 'Amara',
  lastName: 'Okafor',
  emailVerified: true,
  onboardingCompleted: true,
  homeIntroSeen: true,
  plan: 'free',
};
const ACCOUNT = {
  firstName: 'Amara',
  lastName: 'Okafor',
  email: CANDIDATE.email,
  emailVerified: true,
  mobile: '+447700900123',
  homeCountry: 'GB',
  pendingEmail: null,
  hasPassword: true,
  passwordChangedAt: NOW,
  candidate: CANDIDATE,
};

function serve(...bodies: unknown[]) {
  const fetch = vi.fn(() => {
    const body = bodies.shift();
    return Promise.resolve(
      body === undefined
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify({ data: body }), { status: 200 }),
    );
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const call = (fetch: ReturnType<typeof serve>, index = 0) =>
  fetch.mock.calls[index] as unknown as [string, RequestInit];

afterEach(() => {
  vi.unstubAllGlobals();
  useSessionStore.getState().clearSession();
});

describe('createHttpAccountApi', () => {
  it('saves only the changed fields with the access token', async () => {
    useSessionStore.getState().setSession({
      accessToken: 'token-1',
      accessTokenExpiresAt: NOW,
      candidate: CANDIDATE as never,
    });
    const fetch = serve(ACCOUNT);
    const account = await createHttpAccountApi(BASE).updateAccount({ mobile: '07700 900123' });
    expect(account.mobile).toBe('+447700900123');
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/account`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ mobile: '07700 900123' });
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer token-1');
  });

  it('opens the provider pop-up, then connects with its proof', async () => {
    const fetch = serve({ email: CANDIDATE.email, hasPassword: true, linked: [] });
    const proof = vi.fn(() => Promise.resolve('firebase-id-token'));
    await createHttpAccountApi(BASE, proof).connect('apple', new AbortController().signal);
    expect(proof).toHaveBeenCalledWith('apple', expect.any(AbortSignal));
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/account/sign-in-methods/apple`);
    expect(JSON.parse(String(init.body))).toEqual({ idToken: 'firebase-id-token' });
  });

  it('sends nothing when the pop-up was cancelled', async () => {
    const fetch = serve();
    const controller = new AbortController();
    const proof = vi.fn(() => {
      controller.abort();
      return Promise.resolve('code');
    });
    await expect(
      createHttpAccountApi(BASE, proof).connect('google', controller.signal),
    ).rejects.toThrow('Aborted');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('confirms the emailed link and reads the data export', async () => {
    const fetch = serve(
      { email: 'amara@gmail.com', sessionsEnded: 1 },
      {
        status: 'ready',
        requestedAt: NOW,
        readyAt: NOW,
        expiresAt: NOW,
        sizeBytes: 1200,
        nextRequestAt: null,
        download: { url: 'https://files.test/data-exports/a.json?sig=1', expiresAt: NOW },
      },
    );
    const api = createHttpAccountApi(BASE);
    expect(await api.confirmEmailChange('t0ken')).toEqual({
      email: 'amara@gmail.com',
      sessionsEnded: 1,
    });
    expect(call(fetch)[0]).toBe(`${BASE}/account/email-change/confirm`);
    const exported = await api.dataExport();
    expect(exported.download?.url).toContain('data-exports/');
    expect(call(fetch, 1)[0]).toBe(`${BASE}/account/data-export`);
  });

  it('asks for a set-a-password link through the reset route', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 202 })));
    vi.stubGlobal('fetch', fetch);
    await createHttpAccountApi(BASE).sendSetPasswordLink(CANDIDATE.email);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/auth/password/forgot`);
    expect(JSON.parse(String(init.body))).toEqual({ email: CANDIDATE.email });
  });

  it('runs two-step set-up, recovery codes and turning off through the account routes', async () => {
    useSessionStore.getState().setSession({
      accessToken: 'token-2',
      accessTokenExpiresAt: NOW,
      candidate: CANDIDATE as never,
    });
    const codes = Array.from({ length: 10 }, (_, index) => `abcde-${23450 + index}`);
    const fetch = serve(
      { enabled: false, enabledAt: null, recoveryCodesLeft: 0 },
      {
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri: 'otpauth://totp/StudiPod:amara?secret=JBSWY3DPEHPK3PXP&issuer=StudiPod',
        expiresAt: NOW,
      },
      { recoveryCodes: codes, generatedAt: NOW, enabledAt: NOW },
      { recoveryCodes: codes, generatedAt: NOW },
      { enabled: false, enabledAt: null, recoveryCodesLeft: 0 },
    );
    const api = createHttpAccountApi(BASE);
    expect((await api.twoStepStatus()).enabled).toBe(false);
    expect((await api.startTwoStepSetup()).secret).toBe('JBSWY3DPEHPK3PXP');
    expect((await api.confirmTwoStepSetup('123456')).recoveryCodes).toHaveLength(10);
    await api.regenerateRecoveryCodes({ password: 'Harbour#Lantern92' });
    await api.turnOffTwoStep({ password: 'Harbour#Lantern92', code: '654321' });

    const urls = fetch.mock.calls.map((_, index) => call(fetch, index)[0]);
    expect(urls).toEqual([
      `${BASE}/account/two-step`,
      `${BASE}/account/two-step/setup`,
      `${BASE}/account/two-step/setup/confirm`,
      `${BASE}/account/two-step/recovery-codes`,
      `${BASE}/account/two-step/disable`,
    ]);
    expect(JSON.parse(String(call(fetch, 2)[1].body))).toEqual({ code: '123456' });
    expect(JSON.parse(String(call(fetch, 4)[1].body))).toEqual({
      password: 'Harbour#Lantern92',
      code: '654321',
    });
    expect((call(fetch, 0)[1].headers as Record<string, string>).Authorization).toBe(
      'Bearer token-2',
    );
  });
});
