import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { SupportApi } from './contract';
import { createHttpSupportApi } from './http-support-api';

export * from './contract';

let supportApiPromise: Promise<SupportApi> | null = null;

async function createSupportApi(): Promise<SupportApi> {
  return createHttpSupportApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The support tickets API for this environment (created once per page load). */
export function loadSupportApi(): Promise<SupportApi> {
  supportApiPromise ??= createSupportApi().catch((error: unknown) => {
    supportApiPromise = null;
    throw error;
  });
  return supportApiPromise;
}
