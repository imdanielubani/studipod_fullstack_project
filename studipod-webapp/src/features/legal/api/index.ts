import { getApiBaseUrl } from '@/config/env';

import { ApiError } from '@/lib/api/api-error';

import { LEGAL_ERROR_CODES, type LegalApi } from './contract';
import { createHttpLegalApi } from './http-legal-api';

export * from './contract';

let apiPromise: Promise<LegalApi> | null = null;

async function createLegalApi(): Promise<LegalApi> {
  // NODE_ENV is inlined at build time, so production bundles never include the mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockLegalApi } = await import('./mock-legal-api');
    return createMockLegalApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it).
    baseUrl = null;
  }
  return baseUrl ? createHttpLegalApi(baseUrl) : createUnavailableLegalApi();
}

/** For builds without an API URL: the pages show their error state. */
function createUnavailableLegalApi(): LegalApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: LEGAL_ERROR_CODES.unavailable,
        message: 'The legal documents are not available right now.',
      }),
    );
  return { list: unavailable, get: unavailable };
}

/** The legal documents API for this environment (created once per page load). */
export function loadLegalApi(): Promise<LegalApi> {
  apiPromise ??= createLegalApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
