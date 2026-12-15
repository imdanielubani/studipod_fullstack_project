import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { ONBOARDING_ERROR_CODES, type OnboardingApi } from './contract';
import { createHttpOnboardingApi } from './http-onboarding-api';

export * from './contract';

let onboardingApiPromise: Promise<OnboardingApi> | null = null;

/** For builds without an API URL: every call reports onboarding as unavailable. */
function createUnavailableOnboardingApi(): OnboardingApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: ONBOARDING_ERROR_CODES.unavailable,
        message: 'Candidate onboarding is not available yet.',
      }),
    );
  return {
    getProgress: unavailable,
    saveStep: unavailable,
    skipStep: unavailable,
    restart: unavailable,
    finish: unavailable,
    markHomeIntroSeen: unavailable,
    listCountries: unavailable,
    listRegions: unavailable,
    listProfessionCategories: unavailable,
    searchProfessions: unavailable,
    getProfession: unavailable,
    requestProfession: unavailable,
    listEducationLevels: unavailable,
    listExams: unavailable,
    requestExam: unavailable,
    listLanguages: unavailable,
    uploadPhoto: unavailable,
    removePhoto: unavailable,
  };
}

async function createOnboardingApi(): Promise<OnboardingApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch and never
  // include the mock module. The flag is shared with the authentication mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockOnboardingApi } = await import('./mock-onboarding-api');
    return createMockOnboardingApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpOnboardingApi(baseUrl) : createUnavailableOnboardingApi();
}

/** The onboarding API for this environment (created once per page load). */
export function loadOnboardingApi(): Promise<OnboardingApi> {
  onboardingApiPromise ??= createOnboardingApi().catch((error: unknown) => {
    onboardingApiPromise = null;
    throw error;
  });
  return onboardingApiPromise;
}
