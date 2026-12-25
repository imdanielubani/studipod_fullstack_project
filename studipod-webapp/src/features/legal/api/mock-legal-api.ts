import { ApiError } from '@/lib/api/api-error';

import { LEGAL_ERROR_CODES, type LegalApi } from './contract';
import { SAMPLE_LEGAL_DOCUMENTS } from './sample-legal';

const LATENCY_MS = 300;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sample legal documents for development with NEXT_PUBLIC_AUTH_MOCK=true. */
export function createMockLegalApi({
  latencyMs = LATENCY_MS,
}: { latencyMs?: number } = {}): LegalApi {
  return {
    async list() {
      await wait(latencyMs);
      return SAMPLE_LEGAL_DOCUMENTS.map(({ body: _body, ...summary }) => summary);
    },
    async get(key) {
      await wait(latencyMs);
      const found = SAMPLE_LEGAL_DOCUMENTS.find((document) => document.key === key);
      if (!found) {
        throw new ApiError({
          status: 404,
          code: LEGAL_ERROR_CODES.notFound,
          message: 'We couldn’t find this document.',
        });
      }
      return found;
    },
  };
}
