import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { AuditApi } from './contract';
import { createHttpAuditApi } from './http-audit-api';

export * from './contract';

let auditApiPromise: Promise<AuditApi> | null = null;

async function createAuditApi(): Promise<AuditApi> {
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
