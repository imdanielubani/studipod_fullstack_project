import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { FeedApi } from '../api/contract';
import { createMockFeedApi } from '@tests/fixtures/feed-moderation/mock-feed-api';
import { ActivityPage } from './activity-page';
import { StoryReviewPage } from './review/story-review-page';
import { StoriesPage } from './stories-page';

let api: FeedApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadFeedApi: () => Promise.resolve(api),
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/stories',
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

describe('Feed stories list', () => {
  it('lists stories with tab counts, reports, status and pages', async () => {
    renderPage(<StoriesPage />);
    const table = await screen.findByRole('table', { name: 'Feed stories' }, { timeout: 5000 });
    expect(screen.getByRole('tab', { name: 'Reported · 6' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Removed · 2' })).toBeInTheDocument();
    expect(within(table).getByText('Today’s SOE paper, page 2')).toBeInTheDocument();
    expect(within(table).getByText('Photo with no words')).toBeInTheDocument();
    expect(within(table).getAllByText('3 reports').length).toBeGreaterThan(0);
    expect(screen.getByText('Shared today')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Filters/ })).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1–8 of 10 stories')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 9–10 of 10 stories')).toBeInTheDocument();
  });

  it('searches by owner and shows who removed one on the Removed tab', async () => {
    renderPage(<StoriesPage />);
    await screen.findByRole('table', { name: 'Feed stories' }, { timeout: 5000 });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search feed stories' }), {
      target: { value: 'Kevin Shaw' },
    });
    expect(await screen.findByText('Showing 1 of 1 stories')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search feed stories' }), {
      target: { value: '' },
    });
    fireEvent.click(await screen.findByRole('tab', { name: 'Removed · 2' }));
    const table = await screen.findByRole('table', { name: 'Feed stories' }, { timeout: 5000 });
    expect(within(table).getByRole('columnheader', { name: 'Removed by' })).toBeInTheDocument();
    expect(within(table).getByText('Tobi Okonkwo')).toBeInTheDocument();
  });

  it('dismisses the reports on a reported story from its menu', async () => {
    renderPage(<StoriesPage />);
    const dialog = await openMenu('STORY-56', 'Dismiss reports');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'A friendly photo.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dismiss reports' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Reports dismissed' }),
      ),
    );
  });

  it('only offers to view a story without feed.act', async () => {
    signInWith(['feed.view']);
    renderPage(<StoriesPage />);
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for STORY-58' }));
    const menu = screen.getByRole('menu', { name: 'Actions for STORY-58' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View story']);
  });
});

describe('One feed story', () => {
  it('shows the story, its owner, the report and the actions', async () => {
    renderPage(<StoryReviewPage id="story-58" />);
    expect(
      await screen.findByRole('heading', { name: 'Today’s SOE paper, page 2' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Musa Ibrahim' }).length).toBeGreaterThan(0);
    expect(screen.getByText('“Today’s SOE paper, page 2”')).toBeInTheDocument();
    expect(screen.getByText('12 study partners opened it')).toBeInTheDocument();
    expect(screen.getAllByText('Sharing questions from a live exam').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3 people, not shown').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Dismiss reports' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Remove' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(await screen.findByText('Story shared')).toBeInTheDocument();
  });

  it('removes with the emailed code, then restores', async () => {
    renderPage(<StoryReviewPage id="story-57" />);
    await screen.findByRole('heading', { name: 'Day 12 of revision' });
    expect(screen.queryByRole('button', { name: 'Dismiss reports' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/We’ll email you a verification code/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Feed rule 4' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove story' }));
    expect(await screen.findByText('Enter the code we emailed you')).toBeInTheDocument();
    const codeDialog = screen.getByRole('dialog');
    enterCode(codeDialog);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Remove story' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Story removed',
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
    fireEvent.click(within(restoreDialog).getByRole('button', { name: 'Restore story' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Story restored' }),
      ),
    );
  });

  it('offers no actions once a story has run out, and says so', async () => {
    renderPage(<StoryReviewPage id="story-50" />);
    await screen.findByRole('heading', { name: 'Answers to today’s mock' });
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
    expect(screen.getByText(/Its 24 hours are over, so nobody sees it/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dismiss reports' })).not.toBeInTheDocument();
  });

  it('does not offer Restore on a removed story that ran out', async () => {
    renderPage(<StoryReviewPage id="story-49" />);
    await screen.findByRole('heading', { name: 'Promo code for my course' });
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
  });

  it('says when the story can’t be found', async () => {
    renderPage(<StoryReviewPage id="nope" />);
    expect(await screen.findByText('We couldn’t find this story')).toBeInTheDocument();
  });
});

describe('Feed activity stories tab', () => {
  it('lists story actions and opens the story', async () => {
    renderPage(<ActivityPage />);
    fireEvent.click(await screen.findByRole('tab', { name: /^Stories/ }));
    const table = await screen.findByRole('table');
    expect(within(table).getAllByText('STORY-54').length).toBeGreaterThan(0);
    fireEvent.click(within(table).getAllByRole('button')[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('link', { name: 'Open story' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/feed\/stories\/story-/),
    );
  });
});
