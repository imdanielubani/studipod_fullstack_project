import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { phoneHeaderForPath } from '@/features/app-shell/lib/page-header';
import type { ResourcesApi } from '@/features/resources/api';
import {
  createMockResourcesApi,
  mockResourcesState,
  resetMockResourcesState,
} from '@/features/resources/api/mock-resources-api';
import { ResourceDetailScreen } from '@/features/resources/components/resource-detail-screen';
import { ResourcesPage } from '@/features/resources/components/resources-page';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

// These walk through whole flows (several fetches each), so give slow machines room.
configure({ asyncUtilTimeout: 4000 });
vi.setConfig({ testTimeout: 20_000 });

const notifySuccess = vi.fn();
const notifyError = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: (content: unknown) => notifyInfo(content),
    warning: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/resources',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

let api: ResourcesApi;
vi.mock('@/features/resources/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadResourcesApi: () => Promise.resolve(api),
}));

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

/**
 * The library without the Recommended picks, so tests about the grid see every resource in
 * it (the picks are left out of the grid while they show).
 */
const withoutPicks = (mock: ResourcesApi): ResourcesApi => ({
  ...mock,
  list: (query) =>
    query.pageSize === 3
      ? Promise.resolve({ items: [], page: 1, pageSize: 3, total: 0, totalPages: 1 })
      : mock.list(query),
});

const navigate = vi.fn();
const renderLibrary = (tab: 'library' | 'mine' = 'library') =>
  render(<ResourcesPage initialTab={tab} navigate={navigate} />, { wrapper: Providers });
const renderDetail = (id: string) =>
  render(<ResourceDetailScreen resourceId={id} navigate={navigate} />, { wrapper: Providers });

const grid = () => screen.findByRole('list', { name: 'Resources' });
const titles = async () => {
  const list = await grid();
  return within(list)
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);
};

/** What a Label: Value filter button shows (its select is invisible on top). */
const shownOn = (select: HTMLElement) =>
  Array.from(select.parentElement!.querySelectorAll('span[aria-hidden]'))
    .map((node) => node.textContent)
    .filter(Boolean)
    .join(' ');

const fileOf = (name: string, size: number, type = 'application/pdf') => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

const chooseFile = (file: File) =>
  fireEvent.change(screen.getByLabelText(/Choose a file|Change file/), {
    target: { files: [file] },
  });

beforeEach(() => {
  resetMockResourcesState();
  api = withoutPicks(createMockResourcesApi());
  notifySuccess.mockClear();
  notifyError.mockClear();
  notifyInfo.mockClear();
  push.mockClear();
  navigate.mockClear();
  useSessionStore.setState({
    session: {
      accessToken: 'token',
      accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
      candidate: {
        id: '0192f0c4-0000-7000-8000-000000000001',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
        plan: 'free',
      },
    },
  } as never);
});

describe('Resource library', () => {
  it('starts on My exams, then shows every resource, searches and filters', async () => {
    renderLibrary();
    expect(screen.getByRole('button', { name: 'My exams' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    expect(await titles()).not.toContain('SQE1 Contract Law Essentials');
    const list = await grid();
    expect(within(list).getByText('All Health exams')).toBeTruthy();
    expect(within(list).getAllByText('StudiPod team').length).toBeGreaterThan(0);
    expect(within(list).getByText('Amara Nwosu')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'My exams' }));
    await waitFor(async () => expect(await titles()).toContain('SQE1 Contract Law Essentials'));

    fireEvent.change(screen.getByLabelText('Search resources'), { target: { value: 'contract' } });
    await waitFor(async () => expect(await titles()).toEqual(['SQE1 Contract Law Essentials']));

    fireEvent.change(screen.getByLabelText('Search resources'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'powerpoint' } });
    await waitFor(async () =>
      expect(await titles()).toEqual(['Twelve Week Study Planning Toolkit']),
    );

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: 'community' } });
    await waitFor(async () => expect(await titles()).toHaveLength(2));

    fireEvent.change(screen.getByLabelText('From'), { target: { value: 'studipod' } });
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'downloads' } });
    await waitFor(async () =>
      expect(await titles()).toEqual([
        'PLAB 1 High Yield Revision Checklist',
        'Twelve Week Study Planning Toolkit',
        'SQE1 Contract Law Essentials',
      ]),
    );
  });

  it('pages through long lists', async () => {
    const state = mockResourcesState();
    const base = state.resources[0]!;
    state.resources = [
      ...state.resources,
      ...Array.from({ length: 20 }, (_, index) => ({
        ...base,
        id: `extra-${index}`,
        title: `Extra checklist ${index + 1}`,
        createdAt: new Date(Date.parse(base.createdAt) - (index + 1) * 86_400_000).toISOString(),
      })),
    ];
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(20));
    expect(screen.getByText('Page 1 of 2 · 24 resources')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Page 2 of 2 · 24 resources')).toBeTruthy());
    expect(await titles()).toHaveLength(4);
  });

  it('explains what to do when the candidate has no exams yet', async () => {
    api = {
      ...createMockResourcesApi(),
      options: () => Promise.resolve({ exams: [], categories: [], myExamIds: [] }),
    };
    renderLibrary();
    expect(await screen.findByRole('heading', { name: 'Add your exams first' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to My exams' }).getAttribute('href')).toBe(
      '/my-exams',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show every resource' }));
    await waitFor(async () => expect(await titles()).toContain('SQE1 Contract Law Essentials'));
  });

  it('shows an error with Try again', async () => {
    let fails = true;
    const mock = createMockResourcesApi();
    api = {
      ...mock,
      list: (query) =>
        fails
          ? Promise.reject(
              new ApiError({
                status: 500,
                code: 'INTERNAL',
                message: '',
                requestId: 'abcdef123456',
              }),
            )
          : mock.list(query),
    };
    renderLibrary();
    // Server errors get one more try first.
    expect(
      await screen.findByRole('heading', { name: 'We couldn’t load resources' }, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByText('Reference ABCDEF12')).toBeTruthy();
    fails = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(async () => expect(await titles()).toHaveLength(4));
  });

  it('downloads through the signed link and shows the new count', async () => {
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    const list = await grid();
    expect(within(list).getByText(/42 downloads/)).toBeTruthy();
    fireEvent.click(
      within(list).getByRole('button', { name: 'Download PLAB 1 High Yield Revision Checklist' }),
    );
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        'https://files.example.invalid/r-plab-checklist?download=1',
      ),
    );
    expect(await within(list).findByText(/43 downloads/)).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Download started' }),
    );
  });

  it('opens resource pages from the cards', async () => {
    renderLibrary();
    const link = await within(await grid()).findByRole('link', { name: 'Cardiology Flash Notes' });
    expect(link.getAttribute('href')).toBe('/resources/r-cardio-notes');
  });

  it('recommends the most downloaded resources for the candidate’s exams, naming them', async () => {
    api = createMockResourcesApi();
    const list = vi.spyOn(api, 'list');
    renderLibrary();
    const section = await screen.findByRole('region', { name: 'Recommended for you' });
    expect(within(section).getByText('Based on your exams: PLAB 1.')).toBeTruthy();
    const picks = await screen.findByRole('list', { name: 'Recommended for you' });
    expect(
      within(picks)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual([
      'PLAB 1 High Yield Revision Checklist',
      'Twelve Week Study Planning Toolkit',
      'Cardiology Flash Notes',
    ]);
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ myExams: true, sort: 'downloads', page: 1, pageSize: 3 }),
    );
    expect(screen.getByRole('heading', { level: 2, name: 'All resources' })).toBeTruthy();
    // The library below leaves the picks out.
    await waitFor(async () => expect(await titles()).toEqual(['ECG Patterns I Keep Forgetting']));
  });

  it('drops the All resources heading when every resource on the page is a pick', async () => {
    api = createMockResourcesApi();
    const state = mockResourcesState();
    state.resources = state.resources.filter((item) => item.id !== 'r-my-ecg');
    renderLibrary();
    const picks = await screen.findByRole('list', { name: 'Recommended for you' });
    expect(within(picks).getAllByRole('article')).toHaveLength(3);
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Resources' })).toBeNull());
    expect(screen.queryByRole('heading', { name: 'All resources' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Nothing matches' })).toBeNull();
  });

  it('names every exam in the reason line', async () => {
    const mock = createMockResourcesApi();
    api = {
      ...mock,
      options: async () => ({
        ...(await mock.options()),
        myExamIds: ['gb-plab-1', 'gb-final-frca', 'gb-sqe1'],
      }),
    };
    renderLibrary();
    expect(
      await screen.findByText('Based on your exams: PLAB 1, Final FRCA and SQE1.'),
    ).toBeTruthy();
  });

  it('hides the recommendations once the candidate searches, filters, sorts or changes page', async () => {
    api = createMockResourcesApi();
    renderLibrary();
    const region = () => screen.queryByRole('region', { name: 'Recommended for you' });
    await screen.findByRole('region', { name: 'Recommended for you' });

    fireEvent.change(screen.getByLabelText('Search resources'), { target: { value: 'ecg' } });
    expect(region()).toBeNull();
    fireEvent.change(screen.getByLabelText('Search resources'), { target: { value: '' } });
    await screen.findByRole('region', { name: 'Recommended for you' });

    for (const [label, value] of [
      ['Type', 'pdf'],
      ['From', 'community'],
      ['Sort by', 'downloads'],
      ['Exam', 'gb-plab-1'],
      ['Category', 'health'],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      expect(region()).toBeNull();
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: label === 'Sort by' ? 'newest' : '' },
      });
      await screen.findByRole('region', { name: 'Recommended for you' });
    }

    fireEvent.click(screen.getByRole('button', { name: 'My exams' }));
    expect(region()).toBeNull();
    expect(screen.queryByRole('heading', { name: 'All resources' })).toBeNull();
  });

  it('hides the recommendations on page 2 and on My uploads', async () => {
    api = createMockResourcesApi();
    const state = mockResourcesState();
    const base = state.resources[0]!;
    state.resources = [
      ...state.resources,
      ...Array.from({ length: 20 }, (_, index) => ({
        ...base,
        id: `extra-${index}`,
        title: `Extra checklist ${index + 1}`,
        createdAt: new Date(Date.parse(base.createdAt) - (index + 1) * 86_400_000).toISOString(),
      })),
    ];
    renderLibrary();
    await screen.findByRole('region', { name: 'Recommended for you' });
    // Page 1 leaves the 3 picks out of the grid but still counts them.
    await waitFor(async () => expect(await titles()).toHaveLength(17));
    expect(screen.getByText('Page 1 of 2 · 24 resources')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText('Page 2 of 2 · 24 resources')).toBeTruthy());
    expect(screen.queryByRole('region', { name: 'Recommended for you' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'My uploads' }));
    await screen.findByRole('list', { name: 'My uploads' });
    expect(screen.queryByRole('region', { name: 'Recommended for you' })).toBeNull();
  });

  it('hides the recommendations when nothing matches the candidate’s exams', async () => {
    const mock = createMockResourcesApi();
    api = {
      ...mock,
      list: (query) =>
        query.pageSize === 3
          ? Promise.resolve({ items: [], page: 1, pageSize: 3, total: 0, totalPages: 1 })
          : mock.list(query),
    };
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    expect(screen.queryByRole('region', { name: 'Recommended for you' })).toBeNull();
  });

  it('shows the file type as an icon only, with a name for screen readers', async () => {
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    const list = await grid();
    expect(within(list).getAllByRole('img', { name: 'PDF document' }).length).toBe(2);
    expect(within(list).getByRole('img', { name: 'Word document' })).toBeTruthy();
    expect(within(list).getByRole('img', { name: 'PowerPoint presentation' })).toBeTruthy();
    expect(within(list).queryByText('PDF')).toBeNull();
    expect(within(list).queryByText('Word')).toBeNull();
    expect(within(list).queryByText('PowerPoint')).toBeNull();
    // Who added it sits on the kind line, with the exam as a chip.
    const card = within(list)
      .getByRole('link', { name: 'Cardiology Flash Notes' })
      .closest('article')!;
    expect(within(card as HTMLElement).getByText('Shared by a candidate')).toBeTruthy();
    const team = within(list)
      .getByRole('link', { name: 'PLAB 1 High Yield Revision Checklist' })
      .closest('article') as HTMLElement;
    expect(within(team).getByText('StudiPod guide')).toBeTruthy();
    expect(within(team).getByText('StudiPod team')).toBeTruthy();
    expect(within(card as HTMLElement).getByText('Amara Nwosu')).toBeTruthy();
    expect(
      within(card as HTMLElement).getByRole('list', { name: 'Exam and subject' }).textContent,
    ).toBe('PLAB 1');
  });

  it('shows Exam and Category as Label: Value buttons, and Category narrows the exams', async () => {
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    const exam = screen.getByLabelText('Exam') as HTMLSelectElement;
    const category = screen.getByLabelText('Category') as HTMLSelectElement;
    const examButton = exam.parentElement!;
    expect(shownOn(exam)).toBe('Exam: All');
    expect(shownOn(category)).toBe('Category: All');
    expect(examButton.className).toContain('w-full');
    expect(examButton.className).toContain('md:w-auto');

    fireEvent.click(screen.getByRole('button', { name: 'My exams' }));
    fireEvent.change(exam, { target: { value: 'gb-sqe1' } });
    expect(shownOn(exam)).toBe('Exam: SQE1');
    await waitFor(async () => expect(await titles()).toEqual(['SQE1 Contract Law Essentials']));

    fireEvent.change(category, { target: { value: 'health' } });
    expect(shownOn(category)).toBe('Category: Health');
    expect(exam.value).toBe('');
    expect(shownOn(exam)).toBe('Exam: All');
    expect(Array.from(exam.options).map((option) => option.textContent)).toEqual([
      'Any exam',
      'PLAB 1',
      'Final FRCA',
    ]);
  });

  it('keeps My exams, Type, From and Sort by together in the row under the search', async () => {
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    const row = screen.getByRole('button', { name: 'My exams' }).parentElement!;
    for (const label of ['Type', 'From', 'Sort by']) {
      expect(row.contains(screen.getByLabelText(label))).toBe(true);
    }
    expect(row.contains(screen.getByLabelText('Exam'))).toBe(false);
    expect(row.className).toContain('grid-cols-2');
    expect(row.className).toContain('md:grid-cols-[auto_repeat(3,minmax(0,200px))]');
  });

  it('lays the cards out one, two then three across', async () => {
    renderLibrary();
    const list = await grid();
    expect(list.className).toContain('grid-cols-1');
    expect(list.className).toContain('md:grid-cols-2');
    expect(list.className).toContain('xl:grid-cols-3');
  });

  it('has a phone header: Resources is a tab page and its resources go back to it', () => {
    expect(phoneHeaderForPath('/resources')).toMatchObject({ hasTabBar: true });
    expect(phoneHeaderForPath('/resources/r-1')).toMatchObject({
      backHref: '/resources',
      hasTabBar: false,
    });
  });
});

describe('Add resource', () => {
  const openDialog = async () => {
    renderLibrary();
    await waitFor(async () => expect(await titles()).toHaveLength(4));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add resource' })[0]!);
    return screen.findByRole('dialog');
  };

  it('checks the file before uploading anything', async () => {
    const startUpload = vi.spyOn(api, 'startUpload');
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    expect(within(dialog).getByText('Choose a file to upload.')).toBeTruthy();

    chooseFile(fileOf('setup.exe', 1000));
    expect(within(dialog).getByText(/Choose a PDF, Word/)).toBeTruthy();
    chooseFile(fileOf('huge.pdf', 51 * 1024 * 1024));
    expect(within(dialog).getByText(/That file is too large/)).toBeTruthy();
    expect(startUpload).not.toHaveBeenCalled();
  });

  it('uploads with a progress bar, then adds it for the chosen exam and subject', async () => {
    let release: () => void = () => undefined;
    let report: ((fraction: number) => void) | undefined;
    const create = vi.spyOn(api, 'create');
    api.putFile = (_ticket, _file, progress) => {
      report = progress?.onProgress;
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    };
    const dialog = await openDialog();
    chooseFile(fileOf('ecg_rhythms-week1.pdf', 120_000));
    expect((within(dialog).getByLabelText('Title') as HTMLInputElement).value).toBe(
      'ecg rhythms week1',
    );
    expect((within(dialog).getByLabelText('Exam') as HTMLSelectElement).value).toBe('gb-plab-1');
    fireEvent.change(within(dialog).getByLabelText('Subject (optional)'), {
      target: { value: 'Cardiology' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));

    await waitFor(() => expect(report).toBeDefined());
    report?.(0.4);
    await waitFor(() =>
      expect(within(dialog).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40'),
    );
    expect(within(dialog).getByText('Uploading 40%')).toBeTruthy();
    release();
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![0]).toMatchObject({
      title: 'ecg rhythms week1',
      examId: 'gb-plab-1',
      topic: 'Cardiology',
    });
    expect(create.mock.calls[0]![0]).not.toHaveProperty('categoryId');
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Resource added' }),
      ),
    );
    expect(await screen.findByRole('list', { name: 'My uploads' })).toBeTruthy();
  });

  it('adds one for a whole category', async () => {
    const create = vi.spyOn(api, 'create');
    const dialog = await openDialog();
    chooseFile(fileOf('planner.pptx', 2000, ''));
    fireEvent.click(within(dialog).getByLabelText('A whole category'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    expect(within(dialog).getByText('Choose who it’s for.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Category'), { target: { value: 'law' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![0]).toMatchObject({ categoryId: 'law' });
    expect(create.mock.calls[0]![0]).not.toHaveProperty('examId');
  });

  it('shows the server’s field errors and problems', async () => {
    api.create = () =>
      Promise.reject(
        new ApiError({
          status: 400,
          code: 'VALIDATION_FAILED',
          message: '',
          fieldErrors: [{ field: 'title', issue: 'too short' }],
        }),
      );
    const dialog = await openDialog();
    chooseFile(fileOf('notes.docx', 2000));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    expect(
      await within(dialog).findByText('Give it a title of at least 3 characters.'),
    ).toBeTruthy();

    api.startUpload = () =>
      Promise.reject(
        new ApiError({ status: 403, code: 'resources.email_not_verified', message: '' }),
      );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    expect(
      await within(dialog).findByText(/Confirm your email address to add resources/),
    ).toBeTruthy();
  });
});

describe('My uploads', () => {
  it('lists the candidate’s own resources, says when StudiPod removed one, and edits and deletes', async () => {
    const state = mockResourcesState();
    const mine = state.resources.find((item) => item.id === 'r-my-ecg')!;
    state.resources = [
      ...state.resources,
      {
        ...mine,
        id: 'r-my-removed',
        title: 'Old Slides',
        status: 'removed',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    renderLibrary('mine');
    const list = await screen.findByRole('list', { name: 'My uploads' });
    const cards = within(list).getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[1]!).getByText('Removed by StudiPod')).toBeTruthy();
    expect(within(cards[1]!).queryByRole('button', { name: /^Download/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit ECG Patterns I Keep Forgetting' }));
    const editDialog = await screen.findByRole('dialog');
    fireEvent.change(within(editDialog).getByLabelText('Title'), {
      target: { value: 'ECG Patterns' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('link', { name: 'ECG Patterns' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete ECG Patterns' }));
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'ECG Patterns' })).toBeNull());
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Resource deleted' }),
    );
  });

  it('invites a first upload when there are none', async () => {
    mockResourcesState().resources = mockResourcesState().resources.filter((item) => !item.isMine);
    renderLibrary('mine');
    expect(
      await screen.findByRole('heading', { name: 'You haven’t added any resources' }),
    ).toBeTruthy();
  });
});

describe('Resource page', () => {
  it('shows the details and downloads', async () => {
    renderDetail('r-plab-checklist');
    expect(
      (await screen.findAllByText('PLAB 1 High Yield Revision Checklist')).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('PDF (.pdf)')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'PDF document' }).textContent).toBe('');
    expect(screen.getByText('47 KB')).toBeTruthy();
    expect(screen.getAllByText('StudiPod team').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(await screen.findByText('43 downloads')).toBeTruthy();
  });

  it('reports someone else’s resource, needing details for Something else', async () => {
    const report = vi.spyOn(api, 'report');
    renderDetail('r-cardio-notes');
    fireEvent.click(await screen.findByRole('button', { name: 'Report' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Choose what’s wrong.')).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText('Something else'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(within(dialog).getByText('Tell us what’s wrong.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Tell us more'), {
      target: { value: 'Copied from a paid course.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('r-cardio-notes', {
        reason: 'other',
        details: 'Copied from a paid course.',
      }),
    );
    expect(await screen.findByRole('button', { name: 'Reported' })).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Thanks for telling us' }),
    );
  });

  it('says so when it was already reported', async () => {
    api.report = () =>
      Promise.reject(
        new ApiError({ status: 409, code: 'resources.already_reported', message: '' }),
      );
    renderDetail('r-cardio-notes');
    fireEvent.click(await screen.findByRole('button', { name: 'Report' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Spam or advertising'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(notifyInfo).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Already reported' }),
      ),
    );
  });

  it('lets the person who added it edit and delete, not report', async () => {
    renderDetail('r-my-ecg');
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/resources'));
  });

  it('explains a resource that is not available', async () => {
    renderDetail('missing');
    expect(
      await screen.findByRole('heading', { name: 'This resource isn’t available' }),
    ).toBeTruthy();
  });
});
