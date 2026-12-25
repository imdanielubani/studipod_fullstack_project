import { describe, expect, it } from 'vitest';

import {
  buildCountry,
  buildExam,
  buildRequest,
  REQUEST_COUNTS,
} from '@tests/support/examination-management/test-utils';
import {
  CATALOGUE_ENDPOINTS,
  countrySchema,
  examSchema,
  inUseMetaSchema,
  requestCountsSchema,
  requestSchema,
} from './contract';

describe('catalogue schemas', () => {
  it('parses an exam with and without an editor', () => {
    expect(examSchema.parse(buildExam()).updatedBy?.name).toBe('Daniel Ubani');
    expect(examSchema.parse(buildExam({ updatedBy: null })).updatedBy).toBeNull();
  });

  it('rejects an unknown exam status', () => {
    expect(examSchema.safeParse({ ...buildExam(), status: 'draft' }).success).toBe(false);
  });

  it('keeps a request when a newer backend sends an unknown decline reason', () => {
    const parsed = requestSchema.parse({
      ...buildRequest({ status: 'declined' }),
      declineReason: 'out-of-scope',
    });
    expect(parsed.declineReason).toBeNull();
  });

  it('parses request counts with no waiting requests', () => {
    expect(requestCountsSchema.parse({ ...REQUEST_COUNTS, oldestWaitingAt: null }).waiting).toBe(2);
  });

  it('requires two-letter country codes', () => {
    expect(countrySchema.safeParse(buildCountry({ code: 'GBR' })).success).toBe(false);
  });

  it('reads how many candidates use an item from CATALOGUE_IN_USE meta', () => {
    expect(inUseMetaSchema.parse({ candidates: 1284 })).toEqual({ candidates: 1284 });
    expect(inUseMetaSchema.parse({ candidates: 'many' })).toEqual({});
  });
});

describe('CATALOGUE_ENDPOINTS', () => {
  it('encodes ids and the request status', () => {
    expect(CATALOGUE_ENDPOINTS.exam('gb/x')).toBe('admin/catalogue/exams/gb%2Fx');
    expect(CATALOGUE_ENDPOINTS.requests('declined')).toBe(
      'admin/catalogue/requests?status=declined',
    );
    expect(CATALOGUE_ENDPOINTS.countryRegions('GB')).toBe('admin/catalogue/countries/GB/regions');
  });
});
