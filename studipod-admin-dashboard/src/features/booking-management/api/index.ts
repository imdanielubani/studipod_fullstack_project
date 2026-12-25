import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { BookingsApi } from './contract';
import { createHttpBookingsApi } from './http-bookings-api';

export * from './contract';

let apiPromise: Promise<BookingsApi> | null = null;

async function createBookingsApi(): Promise<BookingsApi> {
  return createHttpBookingsApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The bookings API for this environment (created once per page load). */
export function loadBookingsApi(): Promise<BookingsApi> {
  apiPromise ??= createBookingsApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
