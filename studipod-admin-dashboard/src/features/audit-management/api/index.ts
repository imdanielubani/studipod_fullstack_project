import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { AuditApi } from './contract';
import { createHttpAuditApi } from './http-audit-api';

export * from './contract';

let auditApiPromise: Promise<AuditApi> | null = null;

async function createAuditApi(): Promise<AuditApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockAuditApi } = await import('./mock-audit-api');
    return createMockAuditApi();
  }
  return createHttpAuditApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The audit log API for this environment (created once per page load). */
export function loadAuditApi(): Promise<AuditApi> {
  auditApiPromise ??= createAuditApi().catch((error: unknown) => {
    auditApiPromise = null;
    throw error;
  });
  return auditApiPromise;
}
