import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { EXAMS_ERROR_CODES, type ExamsApi } from './contract';
import { createHttpExamsApi } from './http-exams-api';

export * from './contract';

let examsApiPromise: Promise<ExamsApi> | null = null;

/** For builds without an API URL: every call reports the exams as unavailable. */
function createUnavailableExamsApi(): ExamsApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: EXAMS_ERROR_CODES.unavailable,
        message: 'Exams are not available yet.',
      }),
    );
  return {
    getFilters: unavailable,
    listDirectory: unavailable,
    getDirectoryExam: unavailable,
    listMyExams: unavailable,
    addMyExam: unavailable,
    removeMyExam: unavailable,
    saveSubjects: unavailable,
    requestExam: unavailable,
  };
}

async function createExamsApi(): Promise<ExamsApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch and never
  // include the mock module. The flag is shared with the authentication mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockExamsApi } = await import('./mock-exams-api');
    return createMockExamsApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpExamsApi(baseUrl) : createUnavailableExamsApi();
}

/** The exams API for this environment (created once per page load). */
export function loadExamsApi(): Promise<ExamsApi> {
  examsApiPromise ??= createExamsApi().catch((error: unknown) => {
    examsApiPromise = null;
    throw error;
  });
  return examsApiPromise;
}
