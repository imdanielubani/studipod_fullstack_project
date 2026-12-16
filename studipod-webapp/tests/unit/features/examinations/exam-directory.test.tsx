import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ExamsModule from '@/features/examinations/api';
import { usePageHeaderStore } from '@/features/app-shell/lib/page-header';
import { ApiError } from '@/lib/api/api-error';
import { DirectoryExamPage } from '@/features/examinations/components/directory/directory-exam-detail';
import { ExamDirectory } from '@/features/examinations/components/directory/exam-directory';
import type { ExamFilters } from '@/features/examinations/api/contract';
import { EXAMS_ENDPOINTS } from '@/features/examinations/api/http-exams-api';
import {
  directoryQuery,
  directorySearch,
  formatUsualMonths,
  resolveFilters,
  type DirectoryParams,
} from '@/features/examinations/lib/directory-filters';

import {
  examsApi,
  NOT_FOUND,
  NotFoundBoundary,
  renderWithProviders,
  resetExamsApi,
} from './exams-test-utils';

vi.mock('@/features/examinations/api', async (importOriginal) => {
  const actual = await importOriginal<typeof ExamsModule>();
  const { examsApi: api } = await import('./exams-test-utils');
  return { ...actual, loadExamsApi: () => Promise.resolve(api.current) };
});

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/exams',
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
}));

const NO_PARAMS: DirectoryParams = { query: '', category: null, country: null };

const renderDirectory = (params: Partial<DirectoryParams> = {}) =>
  renderWithProviders(<ExamDirectory params={{ ...NO_PARAMS, ...params }} />);

const renderDetail = (id: string) =>
  renderWithProviders(
    <NotFoundBoundary>
      <DirectoryExamPage examId={id} />
    </NotFoundBoundary>,
  );

const card = (name: string) =>
  within(screen.getByRole('list', { name: 'Exams' })).getByRole('listitem', { name });

const FILTERS: ExamFilters = {
  categories: [
    { id: 'medical', label: 'Medical' },
    { id: 'law', label: 'Law' },
  ],
  countries: [
    { code: 'CA', name: 'Canada' },
    { code: 'GB', name: 'United Kingdom' },
  ],
  defaultCategory: 'medical',
  homeCountry: 'GB',
};

beforeEach(() => {
  notifySuccess.mockClear();
  resetExamsApi();
  window.history.replaceState(null, '', '/exams');
});

describe('directory filters', () => {
  it('checks the URL against the filters on offer', () => {
    expect(resolveFilters(NO_PARAMS, FILTERS)).toEqual({
      query: '',
      category: 'medical',
      country: 'all',
    });
    expect(resolveFilters({ query: 'mrc', category: 'all', country: 'CA' }, FILTERS)).toEqual({
      query: 'mrc',
      category: 'all',
      country: 'CA',
    });
    // Unknown values fall back to the defaults.
    expect(resolveFilters({ query: '', category: 'tech', country: 'FR' }, FILTERS)).toEqual({
      query: '',
      category: 'medical',
      country: 'all',
    });
    expect(resolveFilters(NO_PARAMS, { ...FILTERS, defaultCategory: null }).category).toBe('all');
  });

  it('keeps default filters out of the URL and the request', () => {
    const plain = { query: '', category: 'medical', country: 'all' };
    expect(directorySearch(plain, 'medical')).toBe('');
    expect(directorySearch({ query: ' MRC ', category: 'all', country: 'GB' }, 'medical')).toBe(
      '?q=MRC&category=all&country=GB',
    );
    expect(directoryQuery({ query: ' MRC ', category: 'all', country: 'GB' })).toEqual({
      q: 'MRC',
      country: 'GB',
    });
    expect(EXAMS_ENDPOINTS.directory({ q: 'MRC', category: 'medical' })).toBe(
      '/exams?q=MRC&category=medical',
    );
    expect(EXAMS_ENDPOINTS.directory({})).toBe('/exams');
    expect(EXAMS_ENDPOINTS.myExam('a/b')).toBe('/me/exams/a%2Fb');
  });

  it('writes the usual months in short, or all year', () => {
    expect(formatUsualMonths([3, 6, 10], 'en-GB', 'All year')).toBe('Mar · Jun · Oct');
    expect(formatUsualMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'en-GB', 'All year')).toBe(
      'All year',
    );
    expect(formatUsualMonths([], 'en-GB', 'All year')).toBeNull();
  });
});

describe('ExamDirectory', () => {
  it('starts on the candidate’s category and marks exams already in My exams', async () => {
    renderDirectory();

    expect(await screen.findByText('7 Medical exams')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Exam directory' })).toBeTruthy();
    expect(within(card('Final FRCA')).getByText('In My exams')).toBeTruthy();
    expect(within(card('Final FRCA')).getByText('1,240 candidates preparing')).toBeTruthy();
    expect(
      within(card('Primary FRCA'))
        .getByRole('link', { name: 'View details of Primary FRCA' })
        .getAttribute('href'),
    ).toBe('/exams/gb-primary-frca');
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Exam directory',
      hasTabBar: true,
    });
  });

  it('searches as you type and keeps the search in the URL', async () => {
    renderDirectory();
    await screen.findByText('7 Medical exams');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search exams' }), {
      target: { value: 'frca' },
    });

    expect(await screen.findByText('2 results for “frca”')).toBeTruthy();
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Exams' })).getAllByRole('listitem'),
      ).toHaveLength(2),
    );
    expect(window.location.search).toBe('?q=frca');
  });

  it('filters by country from the menu', async () => {
    renderDirectory();
    await screen.findByText('7 Medical exams');
    fireEvent.click(screen.getByRole('button', { name: /Country:/ }));
    const menu = screen.getByRole('menu', { name: 'Country' });
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Canada' }));

    expect(await screen.findByText('1 Medical exam')).toBeTruthy();
    expect(card('MCCQE Part I')).toBeTruthy();
    expect(window.location.search).toBe('?country=CA');
  });

  it('says when the search matches nothing, and clears it', async () => {
    renderDirectory({ query: 'zzz', category: 'all' });
    expect(await screen.findByRole('heading', { name: 'No exams match “zzz”' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('7 Medical exams')).toBeTruthy();
    expect(window.location.search).toBe('');
  });

  it('adds an exam to My exams and says so', async () => {
    renderDirectory();
    await screen.findByText('7 Medical exams');
    fireEvent.click(screen.getByRole('button', { name: 'Add Primary FRCA to My exams' }));

    await waitFor(() => expect(within(card('Primary FRCA')).getByText('In My exams')).toBeTruthy());
    expect((await examsApi.current.listMyExams()).map((exam) => exam.id)).toContain(
      'gb-primary-frca',
    );
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Added to My exams',
        description: 'Primary FRCA is in My exams. You can find partners for it now.',
      }),
    );
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('data-directory-details')).toBe(
        'gb-primary-frca',
      ),
    );
  });

  it('explains why an exam couldn’t be added', async () => {
    // At the limit (1000 exams), the API refuses another.
    vi.spyOn(examsApi.current, 'addMyExam').mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'MY_EXAMS_LIMIT',
        message: 'You can prepare for up to 1000 exams. Remove one to add another.',
        meta: { limit: 1000 },
      }),
    );
    renderDirectory({ category: 'all' });
    await screen.findByText('7 exams');
    fireEvent.click(screen.getByRole('button', { name: 'Add MCCQE Part I to My exams' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('We couldn’t add MCCQE Part I');
    expect(alert.textContent).toContain(
      'You can prepare for up to 1,000 exams. Remove one in My exams to add another.',
    );
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('requests a missing exam under the chosen category, prefilled from the search', async () => {
    const requestExam = vi.spyOn(examsApi.current, 'requestExam');
    renderDirectory({ query: 'MRCEM' });
    const empty = await screen.findByRole('region', { name: 'No exams match “MRCEM”' });
    fireEvent.click(within(empty).getByRole('button', { name: 'Request an exam' }));

    const dialog = screen.getByRole('dialog', { name: 'Request an exam' });
    expect(within(dialog).getByRole('button', { name: /^Category/ }).textContent).toContain(
      'Medical',
    );
    const name = within(dialog).getByRole('textbox', { name: 'Exam name' });
    expect((name as HTMLInputElement).value).toBe('MRCEM');
    fireEvent.change(name, { target: { value: 'MRCEM Primary' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Request sent',
          description: 'We’ll email you when MRCEM Primary is in the directory.',
        }),
      ),
    );
    expect(requestExam).toHaveBeenCalledWith({
      category: 'medical',
      country: 'GB',
      name: 'MRCEM Primary',
      details: '',
    });
  });

  it('keeps the request popup open when sending fails', async () => {
    renderDirectory();
    await screen.findByText('7 Medical exams');
    fireEvent.click(screen.getAllByRole('button', { name: 'Request an exam' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Request an exam' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Exam name' }), {
      target: { value: 'Will fail' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));

    expect(await within(dialog).findByText('We couldn’t send your request')).toBeTruthy();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('shows an error and recovers on Try again', async () => {
    const listDirectory = vi
      .spyOn(examsApi.current, 'listDirectory')
      .mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' }));
    renderDirectory();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'We couldn’t load the directory',
    );
    listDirectory.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('7 Medical exams')).toBeTruthy();
  });

  it('shows the page skeleton until the filters arrive', () => {
    renderDirectory();
    expect(screen.getByText('Loading exams…')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Exams' })).toBeNull();
  });
});

describe('DirectoryExamPage', () => {
  it('asks to add an exam before finding partners for it', async () => {
    renderDetail('gb-primary-frca');

    expect(await screen.findByRole('heading', { level: 1, name: 'Primary FRCA' })).toBeTruthy();
    expect(screen.getByText('Royal College of Anaesthetists · United Kingdom')).toBeTruthy();
    expect(screen.getByText('Mar · Jun · Oct')).toBeTruthy();
    expect(screen.getByText('1,214')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Find partners/ })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Add to My exams' })[0]!);
    expect((await screen.findByRole('link', { name: 'Go to My exams' })).getAttribute('href')).toBe(
      '/my-exams',
    );
    await waitFor(() => expect(screen.getByText('Not set yet')).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Find partners for Primary FRCA' })).toBeTruthy();
  });

  it('shows the candidate’s exam day, and removes the exam after confirming', async () => {
    renderDetail('gb-final-frca');

    expect(await screen.findByText('15 Sep 2027')).toBeTruthy();
    expect(usePageHeaderStore.getState().header).toMatchObject({
      title: 'Final FRCA',
      backHref: '/exams',
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Remove from My exams' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove Final FRCA?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove exam' }));

    await waitFor(() =>
      expect(notifySuccess).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Exam removed' }),
      ),
    );
    expect((await examsApi.current.listMyExams()).map((exam) => exam.id)).toEqual([
      'gb-fficm-final',
    ]);
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Add to My exams' }).length).toBeGreaterThan(0),
    );
  });

  it('never offers to remove the last exam', async () => {
    await examsApi.current.removeMyExam('gb-fficm-final');
    renderDetail('gb-final-frca');
    await screen.findByText('15 Sep 2027');
    expect(screen.queryByRole('button', { name: 'Remove from My exams' })).toBeNull();
  });

  it('reads all year, and hides what an exam hasn’t described', async () => {
    renderDetail('au-amc-cat-mcq');
    expect(await screen.findByRole('heading', { level: 1, name: 'AMC CAT MCQ' })).toBeTruthy();
    expect(screen.getByText('Varies')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'What it covers' })).toBeNull();
    expect(screen.getByText('We’re still writing up this exam’s details.')).toBeTruthy();
  });

  it('shows not found for an exam that isn’t listed', async () => {
    renderDetail('toString');
    expect(await screen.findByText('Page not found')).toBeTruthy();
  });
});
