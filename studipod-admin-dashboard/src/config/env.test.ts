import { afterEach, describe, expect, it, vi } from 'vitest';

import { getPublicEnv, getPublicLinks, getRealtimeUrl } from './env';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getPublicEnv', () => {
  it('returns validated public URLs', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://stuadminapp.studipod.com');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.studipod.com/api/v1');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'wss://ws.studipod.com');
    expect(getPublicEnv().NEXT_PUBLIC_API_URL).toBe('https://api.studipod.com/api/v1');
  });

  it('names the invalid keys without exposing values', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://stuadminapp.studipod.com');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'not a url');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'ftp://ws.studipod.com');
    expect(() => getPublicEnv()).toThrow(
      'Invalid public environment configuration: NEXT_PUBLIC_API_URL, NEXT_PUBLIC_WS_URL',
    );
  });
});

describe('getRealtimeUrl', () => {
  it('returns the gateway address without a trailing slash', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'false');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'http://localhost:3001/');
    expect(getRealtimeUrl()).toBe('http://localhost:3001');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'wss://ws.studipod.com');
    expect(getRealtimeUrl()).toBe('wss://ws.studipod.com');
  });

  it('means no socket when the address is empty or invalid', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'false');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', '');
    expect(getRealtimeUrl()).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'javascript:alert(1)');
    expect(getRealtimeUrl()).toBeNull();
  });

  it('never connects with the development mock', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'ws://localhost:3001');
    expect(getRealtimeUrl()).toBeNull();
  });
});

describe('getPublicEnv without a gateway', () => {
  it('accepts an empty NEXT_PUBLIC_WS_URL', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://stuadminapp.studipod.com');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.studipod.com/api/v1');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', '');
    expect(getPublicEnv().NEXT_PUBLIC_WS_URL).toBeUndefined();
  });
});

describe('getPublicLinks', () => {
  it('returns configured links and hides missing or invalid ones', () => {
    vi.stubEnv('NEXT_PUBLIC_WEBAPP_URL', 'https://app.studipod.com');
    vi.stubEnv('NEXT_PUBLIC_ADMIN_SUPPORT_EMAIL', 'not-an-email');
    vi.stubEnv('NEXT_PUBLIC_ADMIN_HELP_URL', '');
    expect(getPublicLinks()).toEqual({
      webAppUrl: 'https://app.studipod.com',
      adminSupportEmail: null,
      adminHelpCentreUrl: null,
    });
  });

  it('rejects non-web link schemes', () => {
    vi.stubEnv('NEXT_PUBLIC_WEBAPP_URL', 'javascript:alert(1)');
    expect(getPublicLinks().webAppUrl).toBeNull();
  });
});
