import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@/features/examination-management/test-utils';
import { ApiError } from '@/services/http/api-error';

import type * as ApiModule from '../api';
import type { FeedApi } from '../api/contract';
import { createMockFeedApi } from '../api/mock-feed-api';
import { AccessPage } from './access-page';
import { ActivityPage } from './activity-page';
import { CommentsPage } from './comments-page';
import { ContentPage } from './content-page';
import { PhotosPage } from './photos-page';
import { ReviewPage } from './review/review-page';

let api: FeedApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadFeedApi: () => Promise.resolve(api),
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed/posts',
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

const ALL = ['feed.view', 'feed.act', 'feed.review', 'feed.posting_access'];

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

describe('Feed posts', () => {
  it('lists posts with their status counts, reports and status', async () => {
    renderPage(<ContentPage kind="post" />);
    const table = await screen.findByRole('table', { name: 'Feed posts' });
    expect(screen.getByRole('tab', { name: 'Reported · 7' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Held for review · 4/ })).toBeInTheDocument();
    expect(within(table).getAllByText('3 reports').length).toBeGreaterThan(0);
    expect(screen.getByText(/^Showing 1–8 of \d+ posts$/)).toBeInTheDocument();
  });

  it('asks the server for the next page', async () => {
    renderPage(<ContentPage kind="post" />);
    await screen.findByText(/^Showing 1–8 of \d+ posts$/);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText(/^Showing 9–\d+ of \d+ posts$/)).toBeInTheDocument();
  });

  it('explains a search with no results and clears it', async () => {
    renderPage(<ContentPage kind="post" />);
    await screen.findByRole('table', { name: 'Feed posts' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search feed posts' }), {
      target: { value: 'mock oral answers' },
    });
    expect(await screen.findByText('No posts match “mock oral answers”')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await screen.findByText(/^Showing 1–8 of/)).toBeInTheDocument();
  });

  it('needs a reason to hide a post, then hides it', async () => {
    renderPage(<ContentPage kind="post" />);
    const dialog = await openMenu('POST-3121', 'Hide from feed');
    expect(within(dialog).getByText('Hide this post?')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide post' }));
    expect(within(dialog).getByText('Enter a reason before you continue.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Shares questions from this morning’s live exam sitting.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide post' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Post hidden',
          description: 'Only Ifeoma Nwosu can see it now.',
        }),
      ),
    );
  });

  it('says when another admin changed the post first, and closes', async () => {
    api = {
      ...api,
      change: () =>
        Promise.reject(
          new ApiError({
            status: 409,
            code: 'feed.invalid_state',
            message: 'Only live posts can be hidden.',
            requestId: 'req_1',
          }),
        ),
    };
    renderPage(<ContentPage kind="post" />);
    const dialog = await openMenu('POST-3121', 'Hide from feed');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Feed rule 4' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide post' }));
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'This item has already changed' }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('confirms a removal with the emailed code', async () => {
    renderPage(<ContentPage kind="post" />);
    const dialog = await openMenu('POST-3121', 'Remove post');
    expect(within(dialog).getByText(/We’ll email you a verification code/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Feed rule 4' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove post' }));
    expect(await screen.findByText('Enter the code we emailed you')).toBeInTheDocument();
    const codeDialog = screen.getByRole('dialog');
    expect(within(codeDialog).getByText(/d••••@studipod.com/)).toBeInTheDocument();
    enterCode(codeDialog);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Remove post' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Post removed',
          description: 'Ifeoma Nwosu was told why.',
        }),
      ),
    );
  });

  it('approves a post held for review', async () => {
    renderPage(<ContentPage kind="post" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Held for review · 4/ }));
    expect(
      await screen.findByText(
        'Showing 4 of 4 posts waiting · first posts from new accounts wait for an admin',
      ),
    ).toBeInTheDocument();
    const dialog = await openMenu('POST-3086', 'Approve and publish');
    expect(
      within(dialog).getByText(/Kwame Mensah’s first post goes live in Final FRCA/),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve and publish' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Post published' }),
      ),
    );
    expect(await screen.findByRole('tab', { name: /Held for review · 3/ })).toBeInTheDocument();
  });

  it('shows who hid each post and why on the Hidden tab', async () => {
    renderPage(<ContentPage kind="post" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Hidden · \d+/ }));
    const table = await screen.findByRole('table', { name: 'Feed posts' });
    expect(within(table).getByRole('columnheader', { name: 'Hidden by' })).toBeInTheDocument();
    expect(within(table).getAllByText('Selling study materials').length).toBeGreaterThan(0);
  });

  it('explains when the administrator can’t see Feed', () => {
    signInWith([]);
    renderPage(<ContentPage kind="post" />);
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
  });

  it('only offers to view a post without feed.act', async () => {
    signInWith(['feed.view']);
    renderPage(<ContentPage kind="post" />);
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Actions for POST-3121' }));
    const menu = screen.getByRole('menu', { name: 'Actions for POST-3121' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['View post']);
  });
});

describe('Feed reels', () => {
  it('pauses the author’s posting with an end date', async () => {
    renderPage(<ContentPage kind="reel" />);
    const dialog = await openMenu('REEL-2207', 'Pause Kevin Shaw’s posting');
    expect(within(dialog).getByText('Ends on')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Second reel this month filming live exam questions.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pause posting' }));
    const codeDialog = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    enterCode(codeDialog);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Pause posting' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringMatching(/^Posting paused until /),
          description: 'Kevin Shaw was told by email and in the app.',
        }),
      ),
    );
  });
});

describe('Review page', () => {
  it('shows the evidence without naming who reported it, then saves a decision', async () => {
    renderPage(<ReviewPage area="posts" id="post-3121" />);
    expect(await screen.findByRole('heading', { name: 'POST-3121', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('3 people, not shown')).toBeInTheDocument();
    expect(screen.getByText('No one yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'and 2 more' }));
    expect(
      screen.getByText('“Same questions as my exam today, word for word.”'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Decide' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Decide on POST-3121' });
    expect(within(dialog).getByRole('combobox', { name: 'Decision' })).toHaveValue(
      'removeAndPause',
    );
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Shares questions from a live exam sitting (feed rule 4).' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm decision' }));
    const codeDialog = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    enterCode(codeDialog);
    fireEvent.click(within(codeDialog).getByRole('button', { name: 'Confirm decision' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith({
        id: 'feed-Confirm decision',
        title: 'Decision saved',
        description:
          'Post removed and posting paused. Ifeoma Nwosu and the 3 people who reported it were told.',
      }),
    );
    fireEvent.click(await screen.findByRole('tab', { name: 'History' }));
    expect(await screen.findByText('Decided by Daniel Ubani')).toBeInTheDocument();
  });

  it('opens the item as it looks in the feed', async () => {
    renderPage(<ReviewPage area="reels" id="reel-2207" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open in feed' }));
    const dialog = await screen.findByRole('dialog', { name: 'REEL-2207 in the feed' });
    expect(
      within(dialog).getByText(/Watch me answer this oral exam question live/),
    ).toBeInTheDocument();
  });

  it('says when the item doesn’t exist', async () => {
    renderPage(<ReviewPage area="photos" id="photo-0000" />);
    expect(await screen.findByText('We couldn’t find this photo')).toBeInTheDocument();
  });
});

describe('Feed comments', () => {
  it('dismisses reports and tells the people who reported it', async () => {
    renderPage(<CommentsPage />);
    const dialog = await openMenu('COMMENT-8841', 'Dismiss reports');
    expect(
      within(dialog).getByText(
        /Tom Walker’s comment stays up. The 2 people who reported it are told/,
      ),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Strong disagreement, but not a personal attack.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dismiss reports' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Reports dismissed',
          description: 'The 2 people who reported it were told.',
        }),
      ),
    );
  });
});

describe('Feed photos', () => {
  it('asks the author to describe a photo', async () => {
    renderPage(<PhotosPage />);
    fireEvent.click(await screen.findByRole('tab', { name: /No description · \d+/ }));
    const dialog = await openMenu('notes-day3.jpg', 'Ask for a description');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Request sent',
          description: 'Joseph Adeyemi was asked to describe the photo.',
        }),
      ),
    );
  });
});

describe('Posting access', () => {
  it('lets a paused candidate post again', async () => {
    renderPage(<AccessPage />);
    expect(await screen.findByRole('tab', { name: 'Paused · 3' })).toBeInTheDocument();
    const dialog = await openMenu('Ifeoma Nwosu', 'Restore posting now');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Appeal accepted after review.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore posting' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Ifeoma Nwosu can post again' }),
      ),
    );
    expect(await screen.findByRole('tab', { name: 'Paused · 2' })).toBeInTheDocument();
  });
});

describe('Feed activity', () => {
  it('opens an action with its details', async () => {
    renderPage(<ActivityPage />);
    const table = await screen.findByRole('table', { name: 'Feed activity' });
    const firstRow = within(table).getAllByRole('row')[1]!;
    fireEvent.click(within(firstRow).getAllByRole('button')[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Details')).toBeInTheDocument();
    expect(within(dialog).getByText(/^Reason: /)).toBeInTheDocument();
  });
});
