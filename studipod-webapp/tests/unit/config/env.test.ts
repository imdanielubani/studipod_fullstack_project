import { afterEach, describe, expect, it, vi } from 'vitest';

import { getPublicEnv } from '@/config/env';

const VALID = {
  NEXT_PUBLIC_APP_URL: 'https://app.example.com',
  NEXT_PUBLIC_API_URL: 'https://api.example.com/api/v1',
  NEXT_PUBLIC_WS_URL: 'wss://ws.example.com',
  NEXT_PUBLIC_LIVEKIT_URL: 'wss://project.livekit.cloud',
} as const;

function stubEnv(values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
}

describe('getPublicEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns the public settings when every address is valid', () => {
    stubEnv(VALID);

    expect(getPublicEnv()).toEqual(VALID);
  });

  it('names the setting that is empty instead of failing with a bare URL error', () => {
    stubEnv({ ...VALID, NEXT_PUBLIC_LIVEKIT_URL: '' });

    expect(() => getPublicEnv()).toThrow(
      /Invalid public environment configuration: NEXT_PUBLIC_LIVEKIT_URL/,
    );
  });

  it('names every setting that is missing or malformed', () => {
    stubEnv({ ...VALID, NEXT_PUBLIC_APP_URL: '', NEXT_PUBLIC_API_URL: 'not a url' });

    expect(() => getPublicEnv()).toThrow(/NEXT_PUBLIC_APP_URL.*NEXT_PUBLIC_API_URL/);
  });

  it('refuses plain http outside localhost', () => {
    stubEnv({ ...VALID, NEXT_PUBLIC_API_URL: 'http://api.example.com/api/v1' });

    expect(() => getPublicEnv()).toThrow(/NEXT_PUBLIC_API_URL \(Must use https/);
  });

  it('allows plain http and ws on localhost', () => {
    stubEnv({
      ...VALID,
      NEXT_PUBLIC_API_URL: 'http://localhost:3000/api/v1',
      NEXT_PUBLIC_WS_URL: 'ws://localhost:3001',
    });

    expect(getPublicEnv().NEXT_PUBLIC_API_URL).toBe('http://localhost:3000/api/v1');
  });
});
