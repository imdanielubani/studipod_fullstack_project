import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { HelpApi } from './contract';
import { createHttpHelpApi } from './http-help-api';

export * from './contract';

let apiPromise: Promise<HelpApi> | null = null;

async function createHelpApi(): Promise<HelpApi> {
  return createHttpHelpApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The Help centre API for this environment (created once per page load). */
export function loadHelpApi(): Promise<HelpApi> {
  apiPromise ??= createHelpApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
