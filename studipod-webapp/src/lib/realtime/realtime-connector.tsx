'use client';

import { useEffect } from 'react';

import { getApiBaseUrl, getRealtimeUrl } from '@/config/env';
import { renewSession } from '@/features/authentication/api/session-request';
import { useSessionStore } from '@/stores/session-store';

import { startRealtime } from './realtime-hub';

/**
 * The gateway URL when this build talks to the real API and has a gateway; null otherwise
 * (the mock, the built-in sample, or no NEXT_PUBLIC_WS_URL), and the app polls as before.
 */
export function realtimeUrl(): string | null {
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') return null;
  try {
    if (!getApiBaseUrl()) return null;
    return getRealtimeUrl();
  } catch {
    // A malformed URL is a build mistake (next build refuses it too): no socket.
    return null;
  }
}

const currentToken = () => useSessionStore.getState().session?.accessToken ?? null;

/**
 * Mounted once by the app frame: while someone is signed in, keeps one socket per namespace
 * open with their access token (from memory) and closes them when they sign out or another
 * person signs in.
 */
export function RealtimeConnector() {
  const candidateId = useSessionStore((state) => state.session?.candidate.id ?? null);

  useEffect(() => {
    const url = realtimeUrl();
    const baseUrl = getApiBaseUrl();
    if (!candidateId || !url || !baseUrl) return;
    return startRealtime({
      url,
      getToken: currentToken,
      renewToken: async () => (await renewSession(baseUrl)).accessToken,
    });
  }, [candidateId]);

  return null;
}
