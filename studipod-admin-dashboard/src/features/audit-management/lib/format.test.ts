import { describe, expect, it } from 'vitest';

import { NO_AUDIT_FILTERS } from '../api/contract';
import {
  auditFooter,
  countFilters,
  dateRangeLabel,
  describeValue,
  filtersFromParams,
  hasAnyFilter,
  labelOfKey,
  paramsFromFilters,
} from './format';

describe('address bar filters', () => {
  it('reads known values and ignores the rest', () => {
    const read = filtersFromParams(
      new URLSearchParams(
        'q=blocked&area=users&outcome=nope&from=2026-12-01&to=bad&targetType=user&targetId=u1&page=2',
      ),
    );
    expect(read).toEqual({
      ...NO_AUDIT_FILTERS,
      search: 'blocked',
      area: 'users',
      from: '2026-12-01',
      targetType: 'user',
      targetId: 'u1',
      page: 2,
    });
    expect(filtersFromParams(new URLSearchParams('targetId=u1&page=-4'))).toEqual({
      ...NO_AUDIT_FILTERS,
      page: 1,
    });
  });

  it('writes them back the same way', () => {
    const filters = { ...NO_AUDIT_FILTERS, administratorId: 'a1', outcome: 'failure' as const };
    expect(paramsFromFilters(filters, 1)).toBe('administratorId=a1&outcome=failure');
    expect(paramsFromFilters(NO_AUDIT_FILTERS, 3)).toBe('page=3');
    expect(hasAnyFilter(NO_AUDIT_FILTERS)).toBe(false);
    expect(hasAnyFilter(filters)).toBe(true);
    expect(countFilters({ ...filters, from: '2026-12-01', to: '2026-12-02' })).toBe(2);
  });
});

describe('labels', () => {
  it('describes date ranges', () => {
    expect(dateRangeLabel('2026-12-01', '2026-12-07')).toBe('1 Dec 2026 to 7 Dec 2026');
    expect(dateRangeLabel('2026-12-01', null)).toBe('From 1 Dec 2026');
    expect(dateRangeLabel(null, '2026-12-07')).toBe('Up to 7 Dec 2026');
    expect(dateRangeLabel(null, null)).toBeNull();
  });

  it('shows the footer and metadata keys in plain words', () => {
    expect(auditFooter(2, 20, 20, 64)).toBe('Showing 21–40 of 64 events');
    expect(auditFooter(1, 20, 3, 3)).toBe('Showing 3 of 3 events');
    expect(labelOfKey('targetAdministratorId')).toBe('Target administrator id');
    expect(labelOfKey('other_sessions')).toBe('Other sessions');
  });

  it('turns metadata values into text or formatted JSON', () => {
    expect(describeValue(null)).toEqual({ kind: 'text', text: 'None' });
    expect(describeValue(true)).toEqual({ kind: 'text', text: 'Yes' });
    expect(describeValue(['PLAB 1', 'IELTS'])).toEqual({ kind: 'text', text: 'PLAB 1, IELTS' });
    expect(describeValue({ count: 2 })).toEqual({ kind: 'json', text: '{\n  "count": 2\n}' });
  });
});
