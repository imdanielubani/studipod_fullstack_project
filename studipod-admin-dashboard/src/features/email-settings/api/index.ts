import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { EmailSettingsApi } from './contract';
import { createHttpEmailSettingsApi } from './http-email-settings-api';

export * from './contract';

let apiPromise: Promise<EmailSettingsApi> | null = null;

async function createEmailSettingsApi(): Promise<EmailSettingsApi> {
  return createHttpEmailSettingsApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The email settings API for this environment (created once per page load). */
export function loadEmailSettingsApi(): Promise<EmailSettingsApi> {
  apiPromise ??= createEmailSettingsApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
