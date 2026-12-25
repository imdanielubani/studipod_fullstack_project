import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { CatalogueApi } from './contract';
import { createHttpCatalogueApi } from './http-catalogue-api';

export * from './contract';

let catalogueApiPromise: Promise<CatalogueApi> | null = null;

async function createCatalogueApi(): Promise<CatalogueApi> {
  return createHttpCatalogueApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The catalogue API for this environment (created once per page load). */
export function loadCatalogueApi(): Promise<CatalogueApi> {
  catalogueApiPromise ??= createCatalogueApi().catch((error: unknown) => {
    catalogueApiPromise = null;
    throw error;
  });
  return catalogueApiPromise;
}
