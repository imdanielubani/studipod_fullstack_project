import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/http/api-error';
import { signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { FeedApi } from '../api/contract';
import { createMockFeedApi } from '@tests/fixtures/feed-moderation/mock-feed-api';
import { ActivityPage } from './activity-page';
import { CollectionsPage } from './collections-page';
import { CollectionReviewPage } from './review/collection-review-page';

let api: FeedApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadFeedApi: () => Promise.resolve(api),
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/collections',
  useSearchParams: () => new URLSearchParams(),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock('@/components/ui/toast', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notify: toast,
}));

const ALL = ['feed.view', 'feed.act', 'feed.posting_access'];

function renderPage(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  api = createMockFeedApi({ latencyMs: 0 });
  push.mockReset();
  Object.values(toast).forEach((fn) => fn.mockReset());
  signInWith(ALL);
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

async function openMenu(itemName: string, action: string) {
  const table = await screen.findByRole('table');
  fireEvent.click(within(table).getByRole('button', { name: `Actions for ${itemName}` }));
  const menu = screen.getByRole('menu', { name: `Actions for ${itemName}` });
  fireEvent.click(within(menu).getByRole('menuitem', { name: action }));
  return screen.findByRole('dialog');
}

function enterCode(dialog: HTMLElement) {
  within(dialog)
    .getAllByRole('textbox')
    .forEach((input, index) => fireEvent.change(input, { target: { value: String(index + 1) } }));
}

describe('Feed collections list', () => {
  it('lists collections with tab counts, reports, status and pages', async () => {
    renderPage(<CollectionsPage />);
    const table = await screen.findByRole('table', { name: 'Feed collections' }, { timeout: 5000 });
    expect(screen.getByRole('tab', { name: 'Reported · 4' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Removed · 1' })).toBeInTheDocument();
    expect(within(table).getByText('Real SOE questions from today')).toBeInTheDocument();
    expect(within(table).getAllByText('3 reports').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Filters/ })).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1–8 of 9 collections')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 9–9 of 9 collections')).toBeInTheDocument();
  });

  it('searches by owner and shows who removed one on the Removed tab', async () => {
    renderPage(<CollectionsPage />);
    await screen.findByRole('table', { name: 'Feed collections' }, { timeout: 5000 });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search feed collections' }), {
      target: { value: 'Kevin Shaw' },
    });
    expect(await screen.findByText('Showing 1 of 1 collections')).toBeInTheDocument();
    expect(screen.getAllByText('Ward round losers').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search feed collections' }), {
      target: { value: '' },
    });
    fireEvent.click(await screen.findByRole('tab', { name: 'Removed · 1' }));
    const table = await screen.findByRole('table', { name: 'Feed collections' }, { timeout: 5000 });
    expect(within(table).getByRole('columnheader', { name: 'Removed by' })).toBeInTheDocument();
    expect(within(table).getByText('Tobi Okonkwo')).toBeInTheDocument();
  });

  it('dismisses the reports on a reported collection from its menu', async () => {
    renderPage(<CollectionsPage />);
    const dialog = await openMenu('COLLECTION-39', 'Dismiss reports');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'A joke between friends.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dismiss reports' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Reports dismissed' }),
      ),
    );
  });

  it('only offers to view a collection without feed.act', async () => {
    signInWith(['feed.view']);
    renderPage(<CollectionsPage />);
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for COLLECTION-41' }));
    const menu = screen.getByRole('menu', { name: 'Actions for COLLECTION-41' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View collection']);
  });
});

describe('One feed collection', () => {
  it('shows the owner, the posts linked to their pages, the report and the actions', async () => {
    renderPage(<CollectionReviewPage id="collection-41" />);
    expect(
      await screen.findByRole('heading', { name: 'Real SOE questions from today' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Musa Ibrahim' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'POST-3094' })).toHaveAttribute(
      'href',
      '/feed/posts/post-3094',
    );
    expect(screen.getByRole('link', { name: 'REEL-2165' })).toHaveAttribute(
      'href',
      '/feed/reels/reel-2165',
    );
    expect(screen.getAllByText('Sharing questions from a live exam').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3 people, not shown').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Dismiss reports' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Rename' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Remove' }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(await screen.findByText('Collection made')).toBeInTheDocument();
  });

  it('renames with a new title and a reason, and says when the title is the same', async () => {
    renderPage(<CollectionReviewPage id="collection-41" />);
    await screen.findByRole('heading', { name: 'Real SOE questions from today' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Rename' })[0]!);
    const dialog = await screen.findByRole('dialog');
    const title = within(dialog).getByRole('textbox', { name: 'New title' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rename collection' }));
    expect(within(dialog).getByText('Enter a new title before you continue.')).toBeInTheDocument();
    fireEvent.change(title, { target: { value: 'Real SOE questions from today' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'The title named a live exam.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rename collection' }));
    expect(
      within(dialog).getByText('Enter a title that is different from the one now.'),
    ).toBeInTheDocument();
    fireEvent.change(title, { target: { value: 'Revision questions' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rename collection' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Collection renamed',
          description: 'It’s now called “Revision questions”. Musa Ibrahim was told.',
        }),
      ),
    );
    expect(await screen.findByRole('heading', { name: 'Revision questions' })).toBeInTheDocument();
  });

  it('shows the server’s reason when the owner already uses the new title', async () => {
    renderPage(<CollectionReviewPage id="collection-41" />);
    await screen.findByRole('heading', { name: 'Real SOE questions from today' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Rename' })[0]!);
    const dialog = await screen.findByRole('dialog');
    api = {
      ...api,
      change: () =>
        Promise.reject(
          new ApiError({
            status: 409,
            code: 'feed.invalid_state',
            message: 'They already have a collection with this name.',
            requestId: 'req_1',
          }),
        ),
    };
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'New title' }), {
      target: { value: 'Revision notes' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Neutral title' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rename collection' }));
    expect(
      await within(dialog).findByText('They already have a collection with this name.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('removes with the emailed code, then restores', async () => {
    renderPage(<CollectionReviewPage id="collection-40" />);
    await screen.findByRole('heading', { name: 'Cardiac physiology' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/We’ll email you a verification code/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Feed rule 4' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove collection' }));
    expect(await screen.findByText('Enter the code we emailed you')).toBeInTheDocument();
    const codeDialog = screen.getByRole('dialog');
    enterCode(codeDialog);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Remove collection' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Collection removed',
          description: 'Chidi Okafor was told why.',
        }),
      ),
    );
    const restore = await screen.findAllByRole('button', { name: 'Restore' });
    fireEvent.click(restore[0]!);
    const restoreDialog = await screen.findByRole('dialog');
    fireEvent.change(within(restoreDialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Reviewed again' },
    });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: 'Restore collection' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Collection restored' }),
      ),
    );
  });

  it('says when the collection can’t be found', async () => {
    renderPage(<CollectionReviewPage id="nope" />);
    expect(await screen.findByText('We couldn’t find this collection')).toBeInTheDocument();
  });
});

describe('Feed activity collections tab', () => {
  it('lists collection actions and opens the collection', async () => {
    renderPage(<ActivityPage />);
    fireEvent.click(await screen.findByRole('tab', { name: /^Collections/ }));
    const table = await screen.findByRole('table');
    expect(within(table).getAllByText('COLLECTION-38').length).toBeGreaterThan(0);
  });
});
