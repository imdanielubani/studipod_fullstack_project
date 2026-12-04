import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';
import { DirectoryExamDetail } from '@/features/examinations/components/directory/directory-exam-detail';
import { ExamDirectory } from '@/features/examinations/components/directory/exam-directory';
import {
  DIRECTORY_EXAMS,
  directorySearch,
  filterDirectory,
  findDirectoryExam,
  parseCategory,
  parseCountry,
  parseDirectoryPreview,
  type DirectoryFilters,
  type DirectoryPreview,
} from '@/features/examinations/lib/directory-exams';
import { resetMyExamIds, useMyExamIds } from '@/features/examinations/lib/my-exam-ids';
import { messages } from '@/i18n/messages';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/exams',
}));

const DEFAULT_FILTERS: DirectoryFilters = { query: '', category: 'medical', country: 'all' };

function renderWithIntl(ui: ReactElement) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

const renderDirectory = (
  preview: DirectoryPreview = 'default',
  filters: Partial<DirectoryFilters> = {},
) =>
  renderWithIntl(
    <ExamDirectory preview={preview} initialFilters={{ ...DEFAULT_FILTERS, ...filters }} />,
  );

const renderDetail = (id: string) =>
  renderWithIntl(<DirectoryExamDetail exam={findDirectoryExam(id)!} />);

const card = (name: string) =>
  within(screen.getByRole('list', { name: 'Exams' })).getByRole('listitem', { name });

beforeEach(() => {
  notifySuccess.mockClear();
  resetMyExamIds();
  window.history.replaceState(null, '', '/exams');
});

describe('directory data', () => {
  it('accepts only known filters and previews', () => {
    expect(parseCategory('law')).toBe('law');
    expect(parseCategory('all')).toBe('all');
    expect(parseCategory(['law'])).toBe('medical');
    expect(parseCountry('CA')).toBe('CA');
    expect(parseCountry('FR')).toBe('all');
    expect(parseDirectoryPreview('added')).toBe('added');
    expect(parseDirectoryPreview('admin')).toBe('default');
    expect(findDirectoryExam('toString')).toBeNull();
  });

  it('searches names, bodies and summaries within the category and country', () => {
    const names = (filters: Partial<DirectoryFilters>) =>
      filterDirectory(DIRECTORY_EXAMS, { ...DEFAULT_FILTERS, ...filters }).map((e) => e.name);

    expect(names({})).toHaveLength(10);
    expect(names({ query: '  mrc ' })).toEqual(['MRCP (UK) Part 1', 'MRCS Part A', 'MRCOG Part 1']);
    expect(names({ query: 'anaesthetists' })).toEqual(['Final FRCA', 'Primary FRCA']);
    expect(names({ country: 'CA' })).toEqual(['MCCQE Part I']);
    expect(names({ category: 'tech' })).toEqual([]);
  });

  it('keeps default filters out of the URL', () => {
    expect(directorySearch(DEFAULT_FILTERS)).toBe('');
    expect(directorySearch({ query: ' MRC ', category: 'all', country: 'GB' })).toBe(
      '?q=MRC&category=all&country=GB',
    );
  });

  it('never removes the last exam from My exams', () => {
    resetMyExamIds(['final-frca']);
    useMyExamIds.getState().remove('final-frca');
    expect(useMyExamIds.getState().ids).toEqual(['final-frca']);
  });
});

describe('ExamDirectory', () => {
  it('lists the medical exams and marks those already in My exams', () => {
    renderDirectory();

    expect(screen.getByRole('heading', { level: 1, name: 'Exam directory' })).toBeTruthy();
    expect(screen.getByText('10 Medical exams')).toBeTruthy();
    expect(within(card('Final FRCA')).getByText('In My exams')).toBeTruthy();
    expect(within(card('Final FRCA')).getByText('1,240 candidates preparing')).toBeTruthy();
    expect(
      within(card('Primary FRCA'))
        .getByRole('link', { name: 'View details of Primary FRCA' })
        .getAttribute('href'),
    ).toBe('/exams/primary-frca');
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Exam directory',
      hasTabBar: true,
    });
  });

  it('searches as you type and keeps the search in the URL', () => {
    renderDirectory();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search exams' }), {
      target: { value: 'MRC' },
    });

    expect(screen.getByText('3 results for “MRC”')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(window.location.search).toBe('?q=MRC');
  });

  it('filters by country from the menu', () => {
    renderDirectory();
    fireEvent.click(screen.getByRole('button', { name: /Country:/ }));
    const menu = screen.getByRole('menu', { name: 'Country' });
    expect(
      within(menu)
        .getByRole('menuitemradio', { name: 'All countries' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Canada' }));

    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByText('1 Medical exam')).toBeTruthy();
    expect(card('MCCQE Part I')).toBeTruthy();
    expect(window.location.search).toBe('?country=CA');
  });

  it('offers a request when a category has no exams yet', () => {
    renderDirectory('default', { category: 'tech' });
    expect(screen.getByRole('heading', { name: 'No Tech exams yet' })).toBeTruthy();
  });

  it('says when the filters match nothing, and clears them', () => {
    renderDirectory('default', { category: 'all', country: 'CA', query: 'FRCA' });
    expect(screen.getByRole('heading', { name: 'No exams match “FRCA”' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('10 Medical exams')).toBeTruthy();
    expect(window.location.search).toBe('');
  });

  it('names no category when only a country matches nothing', () => {
    renderDirectory('default', { category: 'tech', country: 'GB' });
    expect(screen.getByRole('heading', { name: 'No exams match these filters' })).toBeTruthy();
  });

  it('adds an exam to My exams and says so', async () => {
    renderDirectory();
    fireEvent.click(screen.getByRole('button', { name: 'Add Primary FRCA to My exams' }));

    expect(within(card('Primary FRCA')).getByText('In My exams')).toBeTruthy();
    expect(useMyExamIds.getState().ids).toContain('primary-frca');
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Added to My exams',
        description: 'Primary FRCA is in My exams. You can find partners for it now.',
      }),
    );
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('data-directory-details')).toBe('primary-frca'),
    );
  });

  it('requests a missing exam, prefilled from the search', () => {
    renderDirectory('default', { query: 'MRCEM' });
    const empty = screen.getByRole('region', { name: 'No exams match “MRCEM”' });
    fireEvent.click(within(empty).getByRole('button', { name: 'Request an exam' }));

    const dialog = screen.getByRole('dialog', { name: 'Request an exam' });
    const name = within(dialog).getByRole('textbox', { name: 'Exam name' });
    expect((name as HTMLInputElement).value).toBe('MRCEM');

    fireEvent.change(name, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(within(dialog).getByText('Enter the exam’s name.')).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();

    fireEvent.change(name, { target: { value: 'MRCEM Primary' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Request sent',
        description: 'We’ll email you when MRCEM Primary is in the directory.',
      }),
    );
  });

  it('shows the added preview with its toast', () => {
    renderDirectory('added');
    expect(within(card('Primary FRCA')).getByText('In My exams')).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Added to My exams' }),
    );
  });

  it('shows an error and recovers on Try again', () => {
    renderDirectory('error');
    expect(screen.getByRole('alert').textContent).toContain('We couldn’t load the directory');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(card('Final FRCA')).toBeTruthy();
  });

  it('shows card skeletons while loading', () => {
    renderDirectory('loading');
    expect(screen.getByText('Loading exams…')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Exams' })).toBeNull();
  });
});

describe('DirectoryExamDetail', () => {
  it('asks to add an exam before finding partners for it', () => {
    renderDetail('primary-frca');

    expect(screen.getByRole('heading', { level: 1, name: 'Primary FRCA' })).toBeTruthy();
    expect(screen.getByText('Royal College of Anaesthetists · United Kingdom')).toBeTruthy();
    expect(screen.getByText('Mar · Jun · Oct')).toBeTruthy();
    expect(screen.getByText('1,214')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Find partners/ })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Add to My exams' })[0]!);
    expect(screen.getByRole('link', { name: 'Go to My exams' }).getAttribute('href')).toBe(
      '/my-exams',
    );
    expect(screen.getByText('Not set yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Find partners for Primary FRCA' })).toBeTruthy();
  });

  it('shows the candidate’s exam day and partners, and removes the exam after confirming', async () => {
    renderDetail('final-frca');

    expect(screen.getByText('15 Sep 2027')).toBeTruthy();
    expect(screen.getByText('You have 4 partners for it already.', { exact: false })).toBeTruthy();
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Final FRCA',
      backHref: '/exams',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove from My exams' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove Final FRCA?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove exam' }));

    expect(useMyExamIds.getState().ids).toEqual(['fficm-final']);
    expect(notifySuccess).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Exam removed' }),
    );
    expect(screen.getAllByRole('button', { name: 'Add to My exams' }).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1, name: 'Final FRCA' }),
      ),
    );
  });

  it('never offers to remove the last exam', () => {
    resetMyExamIds(['final-frca']);
    renderDetail('final-frca');
    expect(screen.queryByRole('button', { name: 'Remove from My exams' })).toBeNull();
  });
});
