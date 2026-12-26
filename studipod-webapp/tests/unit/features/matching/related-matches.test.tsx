import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { CandidateCard as CandidateCardData, PersonExam } from '@/features/matching/api';
import { orderMatches, matchOf } from '../../../support/mocks/matching/mock-matching';
import { CandidateCard } from '@/features/matching/components/discover/candidate-card';
import { ConnectDialog } from '@/features/matching/components/discover/connect-dialog';
import { FilterFields } from '@/features/matching/components/discover/filter-fields';
import { PartnerExamList } from '@/features/matching/components/partner-bits';
import { defaultFilters } from '@/features/matching/lib/discover-filters';
import { messages } from '@/i18n/messages';
import { optionWindow } from '@/lib/utilities/option-window';
import { pagedList } from '@/lib/utilities/paged-list';

import {
  sampleCard,
  SAMPLE_CANDIDATES,
  SAMPLE_OPTIONS,
  SAMPLE_RULES,
} from './fixtures/partner-people';

function wrap(ui: ReactNode) {
  // The Connect popup asks for your study times to suggest; these tests never answer it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const RELATED: CandidateCardData = {
  ...sampleCard(SAMPLE_CANDIDATES[0]!),
  name: 'Hannah Lewis',
  firstName: 'Hannah',
  examId: 'final-frca',
  examName: 'Final FRCA',
  matchKind: 'category',
  theirExamId: 'primary-frca',
  theirExamName: 'Primary FRCA',
  categoryName: 'Anaesthetics',
  reasons: [{ kind: 'check', text: 'Preparing for a related exam: Primary FRCA (Anaesthetics)' }],
};

const cardProps = {
  isConnectDisabled: false,
  onOpenProfile: () => undefined,
  onConnect: () => undefined,
  onRespond: () => undefined,
};

describe('a related exam match', () => {
  it('is marked on the card, naming which of your exams it relates to', () => {
    wrap(<CandidateCard candidate={RELATED} examName="Final FRCA" {...cardProps} />);
    expect(screen.getByText('Related exam')).toBeTruthy();
    expect(screen.getByText('Related to your Final FRCA')).toBeTruthy();
    expect(
      screen.getByText('Preparing for a related exam: Primary FRCA (Anaesthetics)'),
    ).toBeTruthy();
  });

  it('is not marked on an exact match, where the first reason already names the exam', () => {
    wrap(
      <CandidateCard
        candidate={{
          ...RELATED,
          matchKind: 'exact',
          reasons: [{ kind: 'check', text: 'Also preparing for Final FRCA and Primary FRCA' }],
        }}
        examName="Final FRCA"
        {...cardProps}
      />,
    );
    expect(screen.queryByText('Related exam')).toBeNull();
    expect(screen.queryByText(/Related to your/)).toBeNull();
    expect(screen.queryByText(/^Matched on/)).toBeNull();
    expect(screen.getAllByText(/Final FRCA/)).toHaveLength(1);
  });

  it('writes the request for both exams', () => {
    wrap(
      <ConnectDialog
        candidate={RELATED}
        examName="Final FRCA"
        noteMaxLength={300}
        expiryDays={7}
        isSending={false}
        onCancel={() => undefined}
        onSend={() => undefined}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Connect with Hannah Lewis' });
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe(
      'Hi Hannah, I’m preparing for the Final FRCA and you’re preparing for the Primary FRCA. Would you like to practise together?',
    );
  });
});

describe('PartnerExamList', () => {
  const exam = (index: number, changes: Partial<PersonExam> = {}): PersonExam => ({
    id: `exam-${index}`,
    name: `Exam ${index}`,
    date: null,
    shared: false,
    related: false,
    ...changes,
  });

  it('tags related exams and reads them out', () => {
    wrap(
      <PartnerExamList
        exams={[exam(1, { shared: true }), exam(2, { related: true }), exam(3)]}
        label="Hannah’s exams"
        sharedLabel="you both prepare for it"
        labelOf={(entry) => entry.name}
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Hannah’s exams' })).getAllByRole(
      'listitem',
    );
    expect(items[1]?.textContent).toBe('Exam 2 · Related, related to one of your exams');
    expect(items[2]?.textContent).toBe('Exam 3');
  });

  it('shows a long list a page at a time, never all 1000 at once', () => {
    const many = Array.from({ length: 1000 }, (_, index) => exam(index + 1));
    wrap(
      <PartnerExamList
        exams={many}
        label="Exams"
        sharedLabel="you both prepare for it"
        labelOf={(entry) => entry.name}
      />,
    );
    const list = () => within(screen.getByRole('list', { name: 'Exams' })).getAllByRole('listitem');
    expect(list()).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Show 8 more' }));
    expect(list()).toHaveLength(16);
  });
});

describe('the Find partners exam filter', () => {
  it('searches hundreds of exams and lists only some at a time', () => {
    const myExams = Array.from({ length: 300 }, (_, index) => ({
      id: `exam-${index + 1}`,
      name: `Exam number ${index + 1}`,
    }));
    const onChange = vi.fn();
    wrap(
      <FilterFields
        filters={defaultFilters()}
        onChange={onChange}
        facets={null}
        overview={{
          emailVerified: true,
          homeCountry: 'GB',
          viewer: { hasTimezone: true, hasSchedule: true },
          myExams,
          options: SAMPLE_OPTIONS,
          rules: SAMPLE_RULES,
          allowance: { limit: 5, used: 0, resetsAt: '2026-12-21T00:00:00.000Z' },
          counts: { partners: 0, received: 0 },
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Exam/ }));
    // "All my exams" and the first 50.
    expect(screen.getAllByRole('option')).toHaveLength(51);
    expect(screen.getByText('Type to find 250 more exams')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Search your exams' }), {
      target: { value: 'number 299' },
    });
    fireEvent.click(screen.getByRole('option', { name: 'Exam number 299' }));
    expect(onChange).toHaveBeenCalledWith({ exam: 'exam-299' });
  });
});

describe('long list helpers', () => {
  it('pages a list, showing a list one past a page whole', () => {
    const items = Array.from({ length: 30 }, (_, index) => index);
    expect(pagedList(items, 8, 8)).toMatchObject({ next: 8, canShowFewer: false });
    expect(pagedList(items, 8, 8).shown).toHaveLength(8);
    expect(pagedList(items, 24, 8)).toMatchObject({ next: 6, canShowFewer: false });
    expect(pagedList(items, 32, 8)).toMatchObject({ next: 0, canShowFewer: true });
    expect(pagedList(items.slice(0, 9), 8, 8)).toMatchObject({ next: 0, canShowFewer: false });
    expect(pagedList(items.slice(0, 9), 8, 8).shown).toHaveLength(9);
  });

  it('windows options by search and counts what is left out', () => {
    const options = Array.from({ length: 120 }, (_, index) => ({ label: `Exam ${index + 1}` }));
    expect(optionWindow(options, '', 50)).toMatchObject({ hidden: 70 });
    expect(optionWindow(options, 'exam 11', 50).options.map((option) => option.label)).toEqual([
      'Exam 11',
      'Exam 110',
      'Exam 111',
      'Exam 112',
      'Exam 113',
      'Exam 114',
      'Exam 115',
      'Exam 116',
      'Exam 117',
      'Exam 118',
      'Exam 119',
    ]);
  });
});

describe('mock matching', () => {
  const person = (
    id: string,
    exams: string[],
    match = 50,
    visibility: 'same-exam' | 'everyone' = 'everyone',
  ) => ({ id, exams: exams.map((examId) => ({ id: examId })), match, visibility });

  it('matches the same exam first, then one in the same category, never one without', () => {
    expect(matchOf(person('a', ['primary-frca']), ['final-frca'])).toEqual({
      kind: 'category',
      examId: 'final-frca',
      theirExamId: 'primary-frca',
      sharedExamIds: [],
    });
    expect(matchOf(person('b', ['usmle-step-1', 'final-frca']), ['final-frca'])).toMatchObject({
      kind: 'exact',
    });
    expect(matchOf(person('c', ['primary-frca'], 90, 'same-exam'), ['final-frca'])).toBeNull();
    expect(matchOf(person('d', ['usmle-step-1']), ['final-frca'])).toBeNull();
  });

  it('orders exact before related, and by the minimum score for recommendations', () => {
    const matched = [
      {
        person: person('low-exact', ['final-frca'], 30),
        match: matchOf(person('x', ['final-frca']), ['final-frca'])!,
      },
      {
        person: person('high-related', ['primary-frca'], 80),
        match: matchOf(person('y', ['primary-frca']), ['final-frca'])!,
      },
      {
        person: person('high-exact', ['final-frca'], 70),
        match: matchOf(person('z', ['final-frca']), ['final-frca'])!,
      },
    ];
    const ids = (recommended: boolean) =>
      orderMatches(matched, recommended).map((entry) => entry.person.id);
    expect(ids(false)).toEqual(['high-exact', 'low-exact', 'high-related']);
    // Every shared exam before any related one, on Home too.
    expect(ids(true)).toEqual(['high-exact', 'low-exact', 'high-related']);
  });

  it('ranks more shared exams first, then the primary exam, naming the primary when shared', () => {
    const both = person('both', ['primary-frca', 'final-frca'], 20);
    const primaryOnly = person('primary-only', ['final-frca'], 40);
    const otherOnly = person('other-only', ['primary-frca'], 90);
    const mine = ['final-frca', 'primary-frca'];
    expect(matchOf(both, mine)).toEqual({
      kind: 'exact',
      examId: 'final-frca',
      theirExamId: 'final-frca',
      sharedExamIds: ['final-frca', 'primary-frca'],
    });
    const matched = [otherOnly, primaryOnly, both].map((entry) => ({
      person: entry,
      match: matchOf(entry, mine)!,
    }));
    expect(orderMatches(matched, false).map((entry) => entry.person.id)).toEqual([
      'both',
      'primary-only',
      'other-only',
    ]);
  });
});
