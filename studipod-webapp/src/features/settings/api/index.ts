import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import {
  DEACTIVATION_ERROR_CODES,
  SUPPORT_ERROR_CODES,
  type DeactivationApi,
  type SupportApi,
} from './contract';
import { createHttpDeactivationApi } from './http-deactivation-api';
import { createHttpSupportApi } from './http-support-api';

export * from './contract';

let supportApiPromise: Promise<SupportApi> | null = null;

/** For builds without an API URL: every call reports support as unavailable. */
function createUnavailableSupportApi(): SupportApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: SUPPORT_ERROR_CODES.unavailable,
        message: 'Contact support is not available yet.',
      }),
    );
  return {
    contactDetails: unavailable,
    createTicket: unavailable,
    listTickets: unavailable,
    attachScreenshot: unavailable,
    summary: unavailable,
    getTicket: unavailable,
    reply: unavailable,
    attachReplyScreenshot: unavailable,
    closeTicket: unavailable,
    screenshot: unavailable,
  };
}

async function createSupportApi(): Promise<SupportApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpSupportApi(baseUrl) : createUnavailableSupportApi();
}

/** The support API for this environment (created once per page load). */
export function loadSupportApi(): Promise<SupportApi> {
  supportApiPromise ??= createSupportApi().catch((error: unknown) => {
    supportApiPromise = null;
    throw error;
  });
  return supportApiPromise;
}

let deactivationApiPromise: Promise<DeactivationApi> | null = null;

/** For builds without an API URL: every call reports deactivation as unavailable. */
function createUnavailableDeactivationApi(): DeactivationApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: DEACTIVATION_ERROR_CODES.unavailable,
        message: 'Deleting your account is not available yet.',
      }),
    );
  return { current: unavailable, request: unavailable, cancel: unavailable };
}

async function createDeactivationApi(): Promise<DeactivationApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    baseUrl = null;
  }
  return baseUrl ? createHttpDeactivationApi(baseUrl) : createUnavailableDeactivationApi();
}

/** The account deactivation API for this environment (created once per page load). */
export function loadDeactivationApi(): Promise<DeactivationApi> {
  deactivationApiPromise ??= createDeactivationApi().catch((error: unknown) => {
    deactivationApiPromise = null;
    throw error;
  });
  return deactivationApiPromise;
}
