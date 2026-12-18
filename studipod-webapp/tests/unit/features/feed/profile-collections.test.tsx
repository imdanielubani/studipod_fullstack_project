import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FeedApiModule from '@/features/feed/api';
import type { ApiPerson, ApiPost, FeedApi } from '@/features/feed/api';
import type * as CollectionsModule from '@/features/feed/api/collections';
import type { CollectionsApi } from '@/features/feed/api/collections-contract';
import { createMockCollectionsApi } from '@/features/feed/api/mock-collections-api';
import { createSampleCollectionsApi } from '@/features/feed/api/sample-collections-api';
import { messages } from '@/i18n/messages';
import { ApiError, isApiError } from '@/lib/api/api-error';

// Collections with the API: the Feed and collections calls go to these fakes. `live.on`
// false runs them on the sample (the in-memory store over your own sample posts).
const live = vi.hoisted(() => ({ on: true }));
const feed = { personPosts: vi.fn() };
const holder: { api: CollectionsApi | null } = { api: null };
const push = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@/features/feed/api', async (importOriginal) => {
  const actual = await importOriginal<typeof FeedApiModule>();
  return {
    ...actual,
    isFeedLive: () => live.on,
    feedSource: () => (live.on ? 'http' : 'sample'),
    getFeedApi: () => feed as unknown as FeedApi,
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
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/profile',
}));

const { LiveCollectionsRow } = await import('@/features/feed/components/profile/live-collections');
const { LiveCollectionPage } =
  await import('@/features/feed/components/profile/live-collection-page');
const { collectionProblem, titleProblem } =
  await import('@/features/feed/components/profile/collection-errors');
const { toCollection } = await import('@/features/feed/hooks/use-collection-queries');
const { useFeedCache } = await import('@/features/feed/lib/feed-cache');
const { useFeedStore } = await import('@/features/feed/lib/feed-store');
const { postsBy } = await import('@/features/feed/lib/sample-feed');

const ME = 'u-me';
const CHIDI = 'u-chidi';

function person(id: string, fullName: string, relationship: ApiPerson['relationship']): ApiPerson {
  return {
    id,
    fullName,
    initials: fullName
      .split(' ')
      .map((part) => part[0])
      .join(''),
    avatarUrl: null,
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    relationship,
  };
}

const MY_SELF = person(ME, 'Daniel Ubani', 'you');
const CHIDI_PERSON = person(CHIDI, 'Chidi Okafor', 'partner');

function post(id: string, author: ApiPerson, overrides: Partial<ApiPost> = {}): ApiPost {
  return {
    id,
    kind: 'post',
    author,
    caption: `Notes ${id}`,
    media: [
      {
        id: `${id}-m`,
        kind: 'photo',
        url: `https://cdn.example.test/${id}.jpg`,
        posterUrl: null,
        alt: '',
        width: 800,
        height: 800,
        durationSeconds: null,
      },
    ],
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
    ...overrides,
  };
}

const MINE = [post('m1', MY_SELF), post('m2', MY_SELF), post('m3', MY_SELF)];
const HELD = post('m4', MY_SELF, { status: 'hidden' });
const THEIRS = [post('c1', CHIDI_PERSON), post('c2', CHIDI_PERSON, { status: 'hidden' })];

function freshApi(): CollectionsApi {
  return createMockCollectionsApi({
    meId: ME,
    posts: [...MINE, HELD, ...THEIRS],
    collections: [
      { id: 'col-notes', ownerId: ME, title: 'Physics notes', postIds: ['m2', 'm1'] },
      { id: 'col-chidi', ownerId: CHIDI, title: 'Oral practice', postIds: ['c1'] },
      { id: 'col-hidden', ownerId: CHIDI, title: 'Only hidden', postIds: ['c2'] },
    ],
  });
}

function renderWith(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

beforeEach(() => {
  live.on = true;
  holder.api = freshApi();
  feed.personPosts.mockReset();
  feed.personPosts.mockResolvedValue({ items: MINE, nextCursor: null });
  push.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  useFeedCache.getState().clear();
});

describe('collections API (mock)', () => {
  it('makes one of your own posts, in the order picked, with the first post as the cover', async () => {
    const api = freshApi();
    const made = await api.create({ title: '  Mock   orals ', postIds: ['m3', 'm1', 'm3'] });
    expect(made).toMatchObject({ title: 'Mock orals', postIds: ['m3', 'm1'], isMine: true });
    expect(made.cover).toEqual({
      kind: 'photo',
      url: 'https://cdn.example.test/m3.jpg',
      posterUrl: null,
    });
    expect((await api.mine()).items.map((item) => item.title)).toEqual([
      'Physics notes',
      'Mock orals',
    ]);
  });

  it('refuses a name you already use, someone else’s post and a 21st collection', async () => {
    const api = freshApi();
    expect(await codeOf(api.create({ title: 'PHYSICS NOTES', postIds: [] }))).toBe(
      'feed.collection_name_taken',
    );
    expect(await codeOf(api.create({ title: 'Mixed', postIds: ['m1', 'c1'] }))).toBe(
      'VALIDATION_FAILED',
    );
    expect(await codeOf(api.create({ title: ' ', postIds: [] }))).toBe('VALIDATION_FAILED');
    for (let index = 0; index < 19; index += 1) {
      await api.create({ title: `Set ${index}`, postIds: [] });
    }
    const error = await api.create({ title: 'One more', postIds: [] }).catch((e: unknown) => e);
    expect(isApiError(error) && error.code).toBe('feed.collection_limit_reached');
    expect(isApiError(error) && error.meta.max).toBe(20);
  });

  it('shows others only what they may see, and hides collections with nothing in them', async () => {
    const api = freshApi();
    expect((await api.personCollections(CHIDI)).items.map((item) => item.title)).toEqual([
      'Oral practice',
    ]);
    expect(await codeOf(api.collection('col-hidden'))).toBe('feed.not_found');
    expect(await codeOf(api.update('col-chidi', { title: 'Mine' }))).toBe('feed.not_found');
    expect(await codeOf(api.remove('col-chidi'))).toBe('feed.not_found');
  });

  it('renames, reorders and deletes your own', async () => {
    const api = freshApi();
    const renamed = await api.update('col-notes', { title: 'physics NOTES', postIds: ['m3'] });
    expect(renamed).toMatchObject({ title: 'physics NOTES', postIds: ['m3'] });
    await api.remove('col-notes');
    expect(await codeOf(api.collection('col-notes'))).toBe('feed.not_found');
  });
});

describe('collection messages', () => {
  it('checks the name before sending', () => {
    expect(titleProblem('   ')).toEqual({ field: 'title', key: 'errors.nameEmpty' });
    expect(titleProblem('x'.repeat(41))?.key).toBe('errors.nameTooLong');
    expect(titleProblem(' Physics ')).toBeNull();
  });

  it('reads the API’s codes', () => {
    const api = (code: string, extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {}) =>
      new ApiError({ status: 400, code, message: 'x', ...extra });
    expect(collectionProblem(api('feed.collection_name_taken'), ' Notes ')).toEqual({
      field: 'title',
      key: 'errors.nameTaken',
      values: { title: 'Notes' },
    });
    expect(
      collectionProblem(api('feed.collection_limit_reached', { meta: { max: 20 } }), 'x'),
    ).toEqual({ field: 'form', key: 'errors.limitReached', values: { max: 20 } });
    expect(
      collectionProblem(
        api('VALIDATION_FAILED', { fieldErrors: [{ field: 'title', issue: 'maxLength' }] }),
        'x',
      ).key,
    ).toBe('errors.nameTooLong');
    expect(
      collectionProblem(
        api('VALIDATION_FAILED', { fieldErrors: [{ field: 'postIds', issue: 'isOwnPost' }] }),
        'x',
      ).key,
    ).toBe('errors.postsChanged');
    expect(collectionProblem(new Error('offline'), 'x').key).toBe('errors.saveFailed');
  });

  it('uses a video’s still as the row’s cover', () => {
    expect(
      toCollection({
        id: 'c',
        ownerId: ME,
        title: 'Reels',
        isMine: true,
        postCount: 1,
        postIds: ['r'],
        cover: { kind: 'video', url: 'https://v.test/r.mp4', posterUrl: 'https://v.test/r.jpg' },
        createdAt: '',
        updatedAt: '',
      }).cover,
    ).toBe('https://v.test/r.jpg');
  });
});

describe('the collections row', () => {
  it('lists your collections and makes a new one from your posts', async () => {
    renderWith(<LiveCollectionsRow personId="me" />);
    const link = await screen.findByRole('link', { name: 'Open the Physics notes collection' });
    expect(link.getAttribute('href')).toBe('/profile/collections/col-notes');

    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    const dialog = await screen.findByRole('dialog', { name: 'New collection' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await within(dialog).findByText('Give your collection a name.')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: 'physics notes' },
    });
    const third = await within(dialog).findByRole('checkbox', { name: 'Notes m3' });
    const first = within(dialog).getByRole('checkbox', { name: 'Notes m1' });
    fireEvent.click(third);
    fireEvent.click(first);
    expect(third.getAttribute('aria-checked')).toBe('true');
    expect(third.textContent).toBe('1');
    expect(first.textContent).toBe('2');
    expect(within(dialog).getByText('2 chosen')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(
      await within(dialog).findByText('You already have a collection called “physics notes”.'),
    ).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Mock orals' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Collection created' }),
      ),
    );
    expect(
      await screen.findByRole('link', { name: 'Open the Mock orals collection' }),
    ).toBeTruthy();
    expect((await holder.api!.mine()).items.at(-1)?.postIds).toEqual(['m3', 'm1']);
  });

  it('shows someone else’s collections without New', async () => {
    renderWith(<LiveCollectionsRow personId={CHIDI} />);
    const link = await screen.findByRole('link', { name: 'Open the Oral practice collection' });
    expect(link.getAttribute('href')).toBe(`/people/${CHIDI}/collections/col-chidi`);
    expect(screen.queryByRole('link', { name: 'Open the Only hidden collection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New collection' })).toBeNull();
  });
});

describe('a collection page', () => {
  it('shows your collection with Edit and Delete, and Delete returns to your profile', async () => {
    renderWith(<LiveCollectionPage personId="me" collectionId="col-notes" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Physics notes' })).toBeTruthy();
    expect(screen.getByText('2 posts')).toBeTruthy();
    const grid = screen.getByRole('list', { name: 'Physics notes' });
    expect(within(grid).getAllByRole('button')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit collection' });
    expect((within(editor).getByLabelText('Name') as HTMLInputElement).value).toBe('Physics notes');
    expect((await within(editor).findByRole('checkbox', { name: 'Notes m2' })).textContent).toBe(
      '1',
    );
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete “Physics notes”?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/profile'));
    expect(toastSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Collection deleted' }),
    );
    expect((await holder.api!.mine()).items.map((item) => item.id)).not.toContain('col-notes');
  });

  it('shows someone else’s collection without Edit or Delete', async () => {
    renderWith(<LiveCollectionPage personId={CHIDI} collectionId="col-chidi" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Oral practice' })).toBeTruthy();
    expect(screen.getByText('1 post by Chidi Okafor')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('says a gone or hidden collection isn’t available', async () => {
    renderWith(<LiveCollectionPage personId={CHIDI} collectionId="col-hidden" />);
    expect(await screen.findByText('This collection isn’t available')).toBeTruthy();
  });
});

describe('collections on the sample', () => {
  const myPosts = () => postsBy('me');

  beforeEach(() => {
    live.on = false;
    holder.api = createSampleCollectionsApi();
  });

  it('starts with your Reels and subjects, and makes, edits and deletes like the API', async () => {
    const api = createSampleCollectionsApi();
    const titles = (await api.mine()).items.map((item) => item.title);
    expect(titles[0]).toBe('Reels');
    expect(titles.length).toBeGreaterThan(1);

    const [first, second] = myPosts();
    const made = await api.create({ title: 'Mock orals', postIds: [second!.id, first!.id] });
    expect(made).toMatchObject({ title: 'Mock orals', isMine: true, postCount: 2 });
    expect(made.postIds).toEqual([second!.id, first!.id]);
    expect(await codeOf(api.create({ title: 'reels', postIds: [] }))).toBe(
      'feed.collection_name_taken',
    );
    // Someone else's sample post can't go in.
    const theirs = postsBy('chidi-okafor')[0]!;
    expect(await codeOf(api.create({ title: 'Theirs', postIds: [theirs.id] }))).toBe(
      'VALIDATION_FAILED',
    );

    await api.update(made.id, { title: 'Orals' });
    await api.remove('reels');
    expect((await api.mine()).items.map((item) => item.title)).toContain('Orals');
    expect((await api.mine()).items.map((item) => item.id)).not.toContain('reels');
  });

  it('leaves a post you delete out of your collections', async () => {
    const api = createSampleCollectionsApi();
    const post = myPosts()[0]!;
    const made = await api.create({ title: 'One post', postIds: [post.id] });
    useFeedStore.setState({ deleted: { ...useFeedStore.getState().deleted, [post.id]: true } });
    expect((await api.collection(made.id)).collection.postCount).toBe(0);
    useFeedStore.setState({ deleted: {} });
  });

  it('shows New on your row and makes a collection from your sample posts', async () => {
    renderWith(<LiveCollectionsRow personId="me" />);
    expect(await screen.findByRole('link', { name: 'Open the Reels collection' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    const dialog = await screen.findByRole('dialog', { name: 'New collection' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Mock orals' } });
    const tiles = await within(dialog).findAllByRole('checkbox');
    // Your posts made this visit, then your older ones.
    const own = new Set([...useFeedStore.getState().myPosts, ...myPosts()].map((post) => post.id));
    expect(tiles.length).toBe(own.size);
    fireEvent.click(tiles[0]!);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(
      await screen.findByRole('link', { name: 'Open the Mock orals collection' }),
    ).toBeTruthy();
    expect(feed.personPosts).not.toHaveBeenCalled();
  });

  it('opens your sample collection with Edit and Delete', async () => {
    renderWith(<LiveCollectionPage personId="me" collectionId="reels" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Reels' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit collection' });
    expect((within(editor).getByLabelText('Name') as HTMLInputElement).value).toBe('Reels');
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete “Reels”?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/profile'));
    expect((await holder.api!.mine()).items.map((item) => item.id)).not.toContain('reels');
  });
});
