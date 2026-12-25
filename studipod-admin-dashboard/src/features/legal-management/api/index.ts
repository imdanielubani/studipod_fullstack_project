import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { LegalApi } from './contract';
import { createHttpLegalApi } from './http-legal-api';

export * from './contract';

let apiPromise: Promise<LegalApi> | null = null;

async function createLegalApi(): Promise<LegalApi> {
  return createHttpLegalApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The legal documents API for this environment (created once per page load). */
export function loadLegalApi(): Promise<LegalApi> {
  apiPromise ??= createLegalApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
