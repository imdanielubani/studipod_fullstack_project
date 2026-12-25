import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  LEGAL_ENDPOINTS as E,
  LEGAL_LIMITS,
  legalChallengeSchema,
  legalDetailSchema,
  legalSummarySchema,
  legalVersionDetailSchema,
  legalVersionPageSchema,
  type LegalApi,
} from './contract';

/** LegalApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpLegalApi(http: HttpClient): LegalApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: 'GET' | 'POST' | 'PUT' = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });

  return {
    list: () => call(E.documents, legalSummarySchema.array()),
    get: (key) => call(E.document(key), legalDetailSchema),
    saveDraft: (key, input) => call(E.draft(key), legalDetailSchema, 'PUT', input),
    startPublish: (key, input) => call(E.publish(key), legalChallengeSchema, 'POST', input),
    confirmPublish: (challengeId, code) =>
      call(E.confirm(challengeId), legalDetailSchema, 'POST', { code }),
    resendCode: (challengeId) => call(E.resend(challengeId), legalChallengeSchema, 'POST', {}),
    versions: (key, page) =>
      call(
        `${E.versions(key)}?page=${page}&pageSize=${LEGAL_LIMITS.pageSize}`,
        legalVersionPageSchema,
      ),
    version: (key, version) => call(E.version(key, version), legalVersionDetailSchema),
    restore: (key, version, revision) =>
      call(E.restore(key, version), legalDetailSchema, 'POST', { revision }),
  };
}
