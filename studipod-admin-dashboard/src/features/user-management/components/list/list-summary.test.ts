import { describe, expect, it } from 'vitest';

import { NO_FILTERS } from '../../api/contract';
import { activeFilterLabels, showingLine, usersFooter } from './list-summary';

describe('showingLine', () => {
  it('shows a range across pages and a plain count on one page', () => {
    expect(showingLine(1, 8, 12480, 'user')).toBe('Showing 1–8 of 12,480 users');
    expect(showingLine(9, 16, 12480, 'user')).toBe('Showing 9–16 of 12,480 users');
    expect(showingLine(1, 1, 1, 'user')).toBe('Showing 1 of 1 user');
    expect(showingLine(1, 3, 3, 'request', ['every request gets an answer within 30 days'])).toBe(
      'Showing 3 of 3 requests · every request gets an answer within 30 days',
    );
  });
});

describe('usersFooter', () => {
  it('words each tab as designed', () => {
    expect(usersFooter('suspended', 1, 8, 8, 41, [])).toBe(
      'Showing 1–8 of 41 suspended users · suspended automatically by the safety rules',
    );
    expect(usersFooter('blocked', 2, 8, 4, 12, [])).toBe('Showing 9–12 of 12 blocked users');
    expect(usersFooter('all', 1, 8, 1, 1, ['Bulgaria', 'USMLE Step 1', 'Plus'])).toBe(
      'Showing 1 of 1 user · Bulgaria, USMLE Step 1, Plus',
    );
  });
});

describe('activeFilterLabels', () => {
  it('names the filters that are on, in the popup’s order', () => {
    const labels = activeFilterLabels(
      { ...NO_FILTERS, status: 'suspended', plan: 'plus', country: 'BG' },
      {
        countries: [{ value: 'BG', label: 'Bulgaria' }],
        exams: [],
        professions: [],
        educationLevels: [],
        blockReasons: [],
      },
    );
    expect(labels).toEqual(['Bulgaria', 'Plus', 'Suspended']);
  });
});
