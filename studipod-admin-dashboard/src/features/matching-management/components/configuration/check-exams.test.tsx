import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { COLLAPSED_COUNT } from '@/components/shared/collapsible-list';

import { MANY_EXAMS_CANDIDATE_ID, createMockMatchingApi } from '../../api/mock-matching-api';
import { ExamComparison, MatchSummary } from './check-exams';

const check = (firstUserId: string, secondUserId: string) =>
  createMockMatchingApi({ latencyMs: 0 }).check({ firstUserId, secondUserId });

// Rendering long lists can be slow on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

describe('Match checker exams', () => {
  it('labels an exact match with the shared exam', async () => {
    render(<MatchSummary result={await check('usr_sarah', 'usr_chidi')} />);
    expect(screen.getByText('Same exam')).toBeTruthy();
    expect(screen.getByText('Matched on Final FRCA')).toBeTruthy();
  });

  it('labels a category match with both exams and the category', async () => {
    render(<MatchSummary result={await check('usr_sarah', MANY_EXAMS_CANDIDATE_ID)} />);
    expect(screen.getByText('Related exam')).toBeTruthy();
    expect(screen.getByText('Final FRCA and Primary FRCA, both Anaesthetics')).toBeTruthy();
  });

  it('says when there is no exam or related exam in common', async () => {
    render(<MatchSummary result={await check('usr_sarah', 'usr_chiamaka')} />);
    expect(screen.getByText('No exam or related exam in common')).toBeTruthy();
  });

  it('collapses a long exam list, matched exam first, and lists related pairs', async () => {
    render(<ExamComparison result={await check('usr_sarah', MANY_EXAMS_CANDIDATE_ID)} />);

    const related = screen.getByRole('list', { name: 'Related exams' });
    expect(within(related).getAllByRole('listitem')).toHaveLength(2);

    const theirs = screen.getByRole('list', { name: 'Oluwaseun Adebayo’s exams' });
    const items = within(theirs).getAllByRole('listitem');
    expect(items).toHaveLength(COLLAPSED_COUNT);
    expect(items[0]?.textContent).toContain('Primary FRCA');
    expect(items[0]?.textContent).toContain('(matched)');

    fireEvent.click(screen.getByRole('button', { name: 'Show all 37' }));
    expect(within(theirs).getAllByRole('listitem')).toHaveLength(37);
    expect(screen.getByText('Oluwaseun Adebayo’s exams (37)')).toBeTruthy();
  });
});
