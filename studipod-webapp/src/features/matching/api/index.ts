import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { PARTNERS_ERROR_CODES, type PartnersApi } from './contract';
import { createHttpPartnersApi } from './http-partners-api';

export * from './contract';

let partnersApiPromise: Promise<PartnersApi> | null = null;

/** For builds without an API URL: every call reports Find partners as unavailable. */
export function createUnavailablePartnersApi(): PartnersApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: PARTNERS_ERROR_CODES.unavailable,
        message: 'Find partners is not available yet.',
      }),
    );
  return {
    overview: unavailable,
    discover: unavailable,
    profile: unavailable,
    suggestableTimes: unavailable,
    sendRequest: unavailable,
    listRequests: unavailable,
    acceptRequest: unavailable,
    declineRequest: unavailable,
    withdrawRequest: unavailable,
    listPartners: unavailable,
    removePartner: unavailable,
    listBlocks: unavailable,
    block: unavailable,
    unblock: unavailable,
    report: unavailable,
  };
}

async function createPartnersApi(): Promise<PartnersApi> {
  // NODE_ENV is inlined at build time, so production bundles never include the mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockPartnersApi } = await import('./mock-partners-api');
    return createMockPartnersApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpPartnersApi(baseUrl) : createUnavailablePartnersApi();
}

/** The Find partners API for this environment (created once per page load). */
export function loadPartnersApi(): Promise<PartnersApi> {
  partnersApiPromise ??= createPartnersApi().catch((error: unknown) => {
    partnersApiPromise = null;
    throw error;
  });
  return partnersApiPromise;
}
