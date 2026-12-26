import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiPerson, ApiPost, FeedApi } from '@/features/feed/api';
import type * as CollectionsModule from '@/features/feed/api/collections';
import type { CollectionsApi } from '@/features/feed/api/collections-contract';
import {
  createMockCollectionsApi,
  type MockCollectionReport,
} from '../../../support/mocks/feed/mock-collections-api';
import { messages } from '@/i18n/messages';
import { isApiError } from '@/lib/api/api-error';

// Reporting someone else's collection, and collections a moderator removed.
const holder: { api: CollectionsApi | null } = { api: null };
const toastSuccess = vi.fn();
const toastError = vi.fn();
const apiRequest = vi.fn();

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => true,
    feedSource: () => 'http',
    getFeedApi: () => ({ personPosts: vi.fn() }) as unknown as FeedApi,
  };
});

vi.mock('@/features/feed/api/collections', async (importOriginal) => {
  const actual = await importOriginal<typeof CollectionsModule>();
  return { ...actual, getCollectionsApi: () => holder.api! };
});

vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => toastSuccess(content),
    error: (content: unknown) => toastError(content),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/profile',
}));

vi.mock('@/lib/api/http-client', () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
}));

vi.mock('@/features/authentication/api/session-request', () => ({
  withAccessToken: (_base: string, run: (token: string) => unknown) => run('token'),
}));

const { LiveCollectionPage } =
  await import('@/features/feed/components/profile/live-collection-page');
const { LiveCollectionsRow } = await import('@/features/feed/components/profile/live-collections');
const { createHttpCollectionsApi } = await import('@/features/feed/api/http-collections-api');
const { useFeedCache } = await import('@/features/feed/lib/feed-cache');

const ME = 'u-me';
const CHIDI = 'u-chidi';

function person(id: string, fullName: string, relationship: ApiPerson['relationship']): ApiPerson {
  return {
    id,
    fullName,
    initials: 'XX',
    avatarUrl: null,
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    relationship,
  };
}

function post(id: string, author: ApiPerson): ApiPost {
  return {
    id,
    kind: 'post',
    author,
    caption: `Notes ${id}`,
    media: [],
    video: null,
    aspect: '1:1',
    audience: 'everyone',
    exams: [],
    postedAt: new Date().toISOString(),
    likeCount: 0,
    isLiked: false,
    likedBy: null,
    commentCount: 0,
    shareCount: 0,
    isSaved: false,
    isEdited: false,
    commentsOff: false,
    isSeen: true,
    status: 'live',
    moderation: null,
    previewComments: [],
  };
}

const MY_SELF = person(ME, 'Daniel Ubani', 'you');
const CHIDI_PERSON = person(CHIDI, 'Chidi Okafor', 'partner');
let reports: MockCollectionReport[] = [];

function freshApi(blockedIds: string[] = []): CollectionsApi {
  reports = [];
  return createMockCollectionsApi({
    meId: ME,
    posts: [post('m1', MY_SELF), post('c1', CHIDI_PERSON)],
    blockedIds,
    reports,
    collections: [
      { id: 'col-mine', ownerId: ME, title: 'Physics notes', postIds: ['m1'] },
      { id: 'col-gone', ownerId: ME, title: 'Taken down', postIds: ['m1'], status: 'removed' },
      { id: 'col-chidi', ownerId: CHIDI, title: 'Oral practice', postIds: ['c1'] },
      {
        id: 'col-removed',
        ownerId: CHIDI,
        title: 'Removed one',
        postIds: ['c1'],
        status: 'removed',
      },
    ],
  });
}

function renderWith(ui: ReactNode, client = new QueryClient()) {
  client.setDefaultOptions({ queries: { retry: false } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error.code;
    throw error;
  }
  throw new Error('Expected it to fail');
}

async function openReport() {
  fireEvent.click(await screen.findByRole('button', { name: 'More options for Oral practice' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Report collection' }));
  return screen.findByRole('dialog', { name: 'Report this collection' });
}

beforeEach(() => {
  holder.api = freshApi();
  toastSuccess.mockReset();
  toastError.mockReset();
  apiRequest.mockReset();
  useFeedCache.getState().clear();
});

describe('collection reports (mock API)', () => {
  it('keeps one report per person, never for your own or an unfit reason', async () => {
    const api = holder.api!;
    await api.report('col-chidi', { reason: 'spam', note: '  Selling notes ' });
    await api.report('col-chidi', { reason: 'harassment' });
    expect(reports).toEqual([{ collectionId: 'col-chidi', reason: 'spam', note: 'Selling notes' }]);
    expect(await codeOf(api.report('col-mine', { reason: 'spam' }))).toBe('feed.not_allowed');
    expect(
      await codeOf(api.report('col-chidi', { reason: 'falseInfo' as unknown as 'spam' })),
    ).toBe('VALIDATION_FAILED');
    expect(await codeOf(api.report('col-removed', { reason: 'spam' }))).toBe('feed.not_found');
  });

  it('hides removed collections from everyone, the owner too, and blocked people’s', async () => {
    const api = holder.api!;
    expect((await api.mine()).items.map((item) => item.id)).toEqual(['col-mine']);
    expect((await api.personCollections(CHIDI)).items.map((item) => item.id)).toEqual([
      'col-chidi',
    ]);
    expect(await codeOf(api.collection('col-gone'))).toBe('feed.not_found');
    expect(await codeOf(api.update('col-gone', { title: 'Back' }))).toBe('feed.not_found');
    const blocked = freshApi([CHIDI]);
    expect(await codeOf(blocked.report('col-chidi', { reason: 'spam' }))).toBe('feed.not_found');
    expect((await blocked.personCollections(CHIDI)).items).toEqual([]);
  });
});

describe('the HTTP collections API', () => {
  it('sends a collection report to the Feed reports route', async () => {
    apiRequest.mockResolvedValue(null);
    const api = createHttpCollectionsApi('https://api.example.test/v1');
    await api.report('col-chidi', { reason: 'liveExam', note: 'Paper 2 answers' });
    expect(apiRequest).toHaveBeenCalledWith(
      'https://api.example.test/v1',
      '/feed/reports',
      expect.objectContaining({
        method: 'POST',
        body: { type: 'collection', id: 'col-chidi', reason: 'liveExam', note: 'Paper 2 answers' },
      }),
    );
  });
});

describe('Report collection', () => {
  it('is in the menu of someone else’s collection only', async () => {
    renderWith(<LiveCollectionPage personId="me" collectionId="col-mine" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Physics notes' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /More options/ })).toBeNull();
    expect(screen.queryByText('Report collection')).toBeNull();
  });

  it('offers the collection reasons and sends the report with a thank-you toast', async () => {
    renderWith(<LiveCollectionPage personId={CHIDI} collectionId="col-chidi" />);
    const dialog = await openReport();
    const reasons = within(dialog)
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')?.textContent ?? '');
    expect(reasons).toEqual([
      'Sharing patient details or private information',
      'Sharing questions from a live exam',
      'Harassment or bullying',
      'Spam or advertising',
      'Something else',
    ]);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(await within(dialog).findByText('Choose a reason to send the report.')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('radio', { name: /Spam or advertising/ }));
    fireEvent.change(within(dialog).getByLabelText('Anything else we should know? (optional)'), {
      target: { value: 'Advertises paid notes' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Thanks for telling us',
          phoneText: 'Thanks. We’ll review the collection.',
        }),
      ),
    );
    expect(reports).toEqual([
      { collectionId: 'col-chidi', reason: 'spam', note: 'Advertises paid notes' },
    ]);
  });

  it('says so when the collection went away before the report was sent', async () => {
    renderWith(<LiveCollectionPage personId={CHIDI} collectionId="col-chidi" />);
    const dialog = await openReport();
    // Chidi Okafor blocked you meanwhile.
    holder.api = freshApi([CHIDI]);
    fireEvent.click(within(dialog).getByRole('radio', { name: /Harassment or bullying/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'This collection isn’t available any more.' }),
      ),
    );
    expect(await screen.findByText('This collection isn’t available')).toBeTruthy();
  });
});

describe('a removed collection', () => {
  it('shows the unavailable state, for its owner too', async () => {
    renderWith(<LiveCollectionPage personId={CHIDI} collectionId="col-removed" />);
    expect(await screen.findByText('This collection isn’t available')).toBeTruthy();
  });

  it('drops from the owner’s row when they open it', async () => {
    const client = new QueryClient();
    renderWith(
      <>
        <LiveCollectionsRow personId="me" />
      </>,
      client,
    );
    expect(
      await screen.findByRole('link', { name: 'Open the Physics notes collection' }),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open the Taken down collection' })).toBeNull();

    // Removed while the row was showing: opening it reloads the row without it.
    const listed = vi.spyOn(holder.api!, 'mine');
    renderWith(<LiveCollectionPage personId="me" collectionId="col-gone" />, client);
    expect(await screen.findByText('This collection isn’t available')).toBeTruthy();
    await waitFor(() => expect(listed).toHaveBeenCalled());
  });
});
