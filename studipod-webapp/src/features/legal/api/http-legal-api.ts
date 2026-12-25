import { z } from 'zod';

import { apiRequest } from '@/lib/api/http-client';

import type { LegalApi, LegalDocument, LegalSummary } from './contract';

/** Legal routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. No sign-in needed. */
export const LEGAL_ENDPOINTS = {
  list: '/legal',
  document: (key: string) => `/legal/${encodeURIComponent(key)}`,
} as const;

const summaryFields = {
  key: z.string().min(1),
  title: z.string().min(1),
  version: z.number().int().positive(),
  publishedAt: z.iso.datetime({ offset: true }),
};

export const legalSummarySchema: z.ZodType<LegalSummary> = z.object(summaryFields);
export const legalDocumentSchema: z.ZodType<LegalDocument> = z.object({
  ...summaryFields,
  body: z.string(),
});

export function createHttpLegalApi(baseUrl: string): LegalApi {
  return {
    list: () => apiRequest(baseUrl, LEGAL_ENDPOINTS.list, { schema: z.array(legalSummarySchema) }),
    get: (key) =>
      apiRequest(baseUrl, LEGAL_ENDPOINTS.document(key), { schema: legalDocumentSchema }),
  };
}
