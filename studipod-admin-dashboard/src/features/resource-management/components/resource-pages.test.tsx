import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  CatalogueExam,
  ProfessionGroup,
} from '@/features/examination-management/api/contract';
import { createApiMock, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ResourcesApiModule from '../api';
import type { ResourcesApi } from '../api/contract';
import { createMockResourcesApi } from '@tests/fixtures/resource-management/mock-resources-api';
import { fileProblem } from './add-resource-dialog';
import { ResourceDetailPage } from './detail/resource-detail-page';
import { ResourcesPage, resourcesFooter } from './list/resources-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/resources',
}));

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const openDownload = vi.fn();
vi.mock('../lib/navigate', () => ({ openDownload: (url: string) => openDownload(url) }));

let api: ResourcesApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourcesApiModule>()),
  loadResourcesApi: () => Promise.resolve(api),
}));

const catalogue = createApiMock();
vi.mock('@/features/examination-management/api/index', () => ({
  loadCatalogueApi: () => Promise.resolve(catalogue),
}));

function renderPage(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  api = createMockResourcesApi({ latencyMs: 0 });
  push.mockReset();
  notifySuccess.mockReset();
  openDownload.mockReset();
  Object.values(catalogue).forEach((fn) => fn.mockReset());
  catalogue.listCountries.mockResolvedValue([{ code: 'GB', name: 'United Kingdom' }] as never);
  signInWith(['resources.view', 'resources.manage', 'exams.manage']);
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('ResourcesPage', () => {
  it('lists every resource with status counts, uploader, downloads and reports', async () => {
    renderPage(<ResourcesPage />);
    const table = await screen.findByRole('table', { name: 'Resources' });
    expect(
      within(table).getByRole('link', { name: 'PLAB 1 High Yield Revision Checklist' }),
    ).toHaveAttribute('href', '/resources/res_plab');
    expect(screen.getByRole('tab', { name: 'All · 3' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Reported · 1' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Amara Nwosu' })).toHaveAttribute(
      'href',
      '/users/usr_amara',
    );
    expect(within(table).getAllByText('StudiPod team').length).toBe(2);
    expect(within(table).getByText('1 open')).toBeInTheDocument();
    expect(screen.getByText('Showing 3 of 3 resources')).toBeInTheDocument();
  });

  it('filters by tab and explains a search with no match', async () => {
    renderPage(<ResourcesPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Reported · 1' }));
    expect(await screen.findByText('Showing 1 of 1 resource')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search resources' }), {
      target: { value: 'nothing like this' },
    });
    expect(await screen.findByText('No resources match “nothing like this”')).toBeInTheDocument();
  });

  it('opens on the Reported tab as Reported resources', async () => {
    renderPage(<ResourcesPage variant="reported" />);
    expect(await screen.findByRole('heading', { name: 'Reported resources' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Reported · 1' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const table = await screen.findByRole('table', { name: 'Resources' });
    expect(within(table).getAllByText('Sepsis First Hour Notes').length).toBeGreaterThan(0);
    expect(within(table).queryByText('SQE1 Contract Law Essentials')).not.toBeInTheDocument();
  });

  it('shows no list without resources.view', () => {
    signInWith(['exams.view']);
    renderPage(<ResourcesPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('offers no add button or remove action with view only', async () => {
    signInWith(['resources.view']);
    renderPage(<ResourcesPage />);
    await screen.findByRole('table', { name: 'Resources' });
    expect(screen.queryByRole('button', { name: /Add resource/ })).not.toBeInTheDocument();
  });

  it('summarises the page range in the footer', () => {
    expect(resourcesFooter(1, 20, 3, 3)).toBe('Showing 3 of 3 resources');
    expect(resourcesFooter(2, 20, 20, 46)).toBe('Showing 21–40 of 46 resources');
  });
});

describe('ResourceDetailPage', () => {
  it('shows the file, downloads with each downloader and the StudiPod team as uploader', async () => {
    renderPage(<ResourceDetailPage id="res_plab" />);
    expect(
      await screen.findByRole('heading', { name: 'PLAB 1 High Yield Revision Checklist' }),
    ).toBeInTheDocument();
    expect(screen.getByText('res_plab.pdf')).toBeInTheDocument();
    const downloads = await screen.findByRole('list', { name: 'Candidates who downloaded it' });
    expect(within(downloads).getByRole('link', { name: 'Tunde Bello' })).toHaveAttribute(
      'href',
      '/users/usr_tunde',
    );
    expect(within(downloads).getByText(/2 downloads/)).toBeInTheDocument();
    expect(screen.getByText('3 downloads by 2 candidates.')).toBeInTheDocument();
    expect(screen.getAllByText('StudiPod team').length).toBeGreaterThan(0);
  });

  it('downloads through a signed link without fetching the file', async () => {
    renderPage(<ResourceDetailPage id="res_plab" />);
    const [button] = await screen.findAllByRole('button', { name: 'Download' });
    fireEvent.click(button!);
    await waitFor(() =>
      expect(openDownload).toHaveBeenCalledWith(
        'https://files.example.com/res_plab.pdf?download=1',
      ),
    );
  });

  it('removes a resource with a reason, then restores it', async () => {
    renderPage(<ResourceDetailPage id="res_plab" />);
    const [remove] = await screen.findAllByRole('button', { name: 'Remove' });
    fireEvent.click(remove!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove resource' }));
    expect(
      await within(dialog).findByText('Enter a reason of at least 3 characters.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Reason (required)'), {
      target: { value: 'Copyrighted material' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove resource' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'PLAB 1 High Yield Revision Checklist is removed' }),
      ),
    );
    expect(await screen.findByText(/Copyrighted material/)).toBeInTheDocument();

    const [restore] = await screen.findAllByRole('button', { name: 'Restore' });
    fireEvent.click(restore!);
    const second = await screen.findByRole('dialog');
    fireEvent.change(within(second).getByLabelText('Reason (required)'), {
      target: { value: 'Permission confirmed' },
    });
    fireEvent.click(within(second).getByRole('button', { name: 'Restore resource' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'PLAB 1 High Yield Revision Checklist is live again' }),
      ),
    );
  });

  it('resolves an open report with a note', async () => {
    renderPage(<ResourceDetailPage id="res_sepsis" />);
    const reports = await screen.findByRole('list', { name: 'Reports about this resource' });
    expect(within(reports).getByRole('link', { name: 'Tunde Bello' })).toBeInTheDocument();
    fireEvent.click(within(reports).getByRole('button', { name: 'Resolve report' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Note (required)'), {
      target: { value: 'Checked: it is a free guide.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve report' }));
    expect(await screen.findByText('No open reports.')).toBeInTheDocument();
    expect(
      screen.getByText(/Resolved by Daniel Ubani on .*: Checked: it is a free guide\./),
    ).toBeInTheDocument();
  });

  it('shows the uploader card for a candidate upload', async () => {
    renderPage(<ResourceDetailPage id="res_sepsis" />);
    expect(await screen.findByText('amara.nwosu@example.com')).toBeInTheDocument();
  });

  it('is read only with resources.view alone', async () => {
    signInWith(['resources.view']);
    renderPage(<ResourceDetailPage id="res_sepsis" />);
    expect(await screen.findByText('You can view this resource')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resolve report' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Download' }).length).toBeGreaterThan(0);
  });

  it('explains a missing resource', async () => {
    renderPage(<ResourceDetailPage id="res_missing" />);
    expect(await screen.findByText('We couldn’t find this resource')).toBeInTheDocument();
  });
});

const pdf = (name = 'cardiology-notes.pdf', size = 2048) =>
  new File([new Uint8Array(size)], name, { type: 'application/pdf' });

async function openAddDialog() {
  renderPage(<ResourcesPage />);
  const [add] = await screen.findAllByRole('button', { name: /Add resource/ });
  fireEvent.click(add!);
  return screen.findByRole('dialog');
}

describe('AddResourceDialog', () => {
  it('checks the file type and size before uploading', () => {
    expect(fileProblem(null)).toBe('Choose a file to upload.');
    expect(fileProblem(pdf('notes.txt'))).toMatch(/Choose a PDF, Word/);
    expect(fileProblem(pdf('huge.pdf', 50 * 1024 * 1024 + 1))).toMatch(/too large/);
    expect(fileProblem(pdf())).toBeNull();
  });

  it('uploads with progress and adds the resource for an exam', async () => {
    const dialog = await openAddDialog();
    fireEvent.change(within(dialog).getByLabelText('File'), { target: { files: [pdf()] } });
    expect(within(dialog).getByLabelText('Title')).toHaveValue('cardiology notes');
    fireEvent.change(within(dialog).getByLabelText('Exam'), { target: { value: 'gb-plab-1' } });
    fireEvent.change(within(dialog).getByLabelText('Subject (optional)'), {
      target: { value: 'Cardiology' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/resources\/res_new_/)),
    );
    const id = (push.mock.calls[0]![0] as string).split('/').pop()!;
    const created = await api.getResource(id);
    expect(created).toMatchObject({
      title: 'cardiology notes',
      topic: 'Cardiology',
      exam: { id: 'gb-plab-1' },
    });
  });

  it('asks for the missing pieces instead of uploading', async () => {
    const dialog = await openAddDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add resource' }));
    expect(await within(dialog).findByText('Choose a file to upload.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose the exam it is for.')).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('adds a new exam inline', async () => {
    catalogue.createExam.mockResolvedValue({ id: 'gb-new', name: 'MRCP Part 1' } as CatalogueExam);
    const dialog = await openAddDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add a new exam' }));
    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'MRCP Part 1' },
    });
    await within(dialog).findByRole('option', { name: 'United Kingdom' });
    fireEvent.change(within(dialog).getByLabelText('Country'), { target: { value: 'GB' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save exam' }));
    await waitFor(() =>
      expect(catalogue.createExam).toHaveBeenCalledWith({
        name: 'MRCP Part 1',
        countryCode: 'GB',
        groupId: null,
        live: true,
      }),
    );
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'MRCP Part 1 was added' }),
      ),
    );
  });

  it('adds a new category inline and uses it for a whole-category resource', async () => {
    catalogue.createGroup.mockResolvedValue({ id: 'law', name: 'Law' } as ProfessionGroup);
    const dialog = await openAddDialog();
    fireEvent.click(within(dialog).getByLabelText('A whole exam category'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add a new category' }));
    fireEvent.change(within(dialog).getByLabelText('Category name'), { target: { value: 'Law' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save category' }));
    await waitFor(() => expect(catalogue.createGroup).toHaveBeenCalledWith('Law'));
    await waitFor(() => expect(within(dialog).getByLabelText('Category')).toHaveValue('law'));
  });

  it('disables adding exams and categories without exams.manage', async () => {
    signInWith(['resources.view', 'resources.manage']);
    const dialog = await openAddDialog();
    expect(within(dialog).getByRole('button', { name: 'Add a new exam' })).toBeDisabled();
    expect(
      within(dialog).getByText('Adding exams and categories needs the exams.manage permission.'),
    ).toBeInTheDocument();
  });
});
