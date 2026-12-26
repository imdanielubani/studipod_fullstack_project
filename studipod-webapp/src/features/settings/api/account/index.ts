import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { ACCOUNT_ERROR_CODES, type AccountApi } from './contract';
import { createHttpAccountApi } from './http-account-api';

export * from './contract';

let accountApiPromise: Promise<AccountApi> | null = null;

/** Builds without an API URL: every call reports the account as unavailable. */
function createUnavailableAccountApi(): AccountApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: ACCOUNT_ERROR_CODES.unavailable,
        message: 'Your account settings aren’t available right now.',
      }),
    );
  return {
    getAccount: unavailable,
    updateAccount: unavailable,
    requestEmailChange: unavailable,
    resendEmailChange: unavailable,
    cancelEmailChange: unavailable,
    confirmEmailChange: unavailable,
    changePassword: unavailable,
    sendSetPasswordLink: unavailable,
    listDevices: unavailable,
    logOutDevice: unavailable,
    logOutOtherDevices: unavailable,
    signInMethods: unavailable,
    connect: unavailable,
    disconnect: unavailable,
    dataExport: unavailable,
    requestDataExport: unavailable,
    twoStepStatus: unavailable,
    startTwoStepSetup: unavailable,
    confirmTwoStepSetup: unavailable,
    regenerateRecoveryCodes: unavailable,
    turnOffTwoStep: unavailable,
    calendarConnections: unavailable,
    connectCalendar: unavailable,
    disconnectCalendar: unavailable,
    preferences: unavailable,
    updatePreferences: unavailable,
    saveCookieChoices: unavailable,
  };
}

async function createAccountApi(): Promise<AccountApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpAccountApi(baseUrl) : createUnavailableAccountApi();
}

/** The account settings API for this environment (created once per page load). */
export function loadAccountApi(): Promise<AccountApi> {
  accountApiPromise ??= createAccountApi().catch((error: unknown) => {
    accountApiPromise = null;
    throw error;
  });
  return accountApiPromise;
}

/** Tests: the next load starts a fresh account. */
export function resetAccountApi(): void {
  accountApiPromise = null;
}
