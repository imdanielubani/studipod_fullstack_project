import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as StoryUpload from '@/features/feed/components/stories/story-upload';

import { createMockStoriesApi, type MockStory } from '../../../support/mocks/feed/mock-stories-api';
import {
  createSampleStoriesApi,
  sampleStories,
} from '../../../support/mocks/feed/sample-stories-api';
import { resetStoriesApi, type ApiStory, type StoriesApi } from '@/features/feed/api/stories';
import { ProfileStoryRing } from '@/features/feed/components/stories/profile-story-ring';
import { StoriesTray } from '@/features/feed/components/stories/stories-tray';
import { StoryCreateDialog } from '@/features/feed/components/stories/story-create';
import {
  firstUnseenIndex,
  nextStep,
  previousStep,
  storyTimeLeft,
} from '@/features/feed/components/stories/story-steps';
import { StoryViewerOverlay } from '@/features/feed/components/stories/story-viewer';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { useStoryUi } from '@/features/feed/lib/story-ui-store';
import { ME_ID } from '../../../support/fixtures/feed/sample-feed';
import { messages } from '@/i18n/messages';
import { MY_POSTS, seedSampleFeed } from '../../../support/fixtures/feed/sample-feed';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    warning: vi.fn(),
    dismiss: vi.fn(),
  },
}));

// Uploads go to the test stories API's own store, as the API's upload would.
vi.mock('@/features/feed/components/stories/story-upload', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const { addSampleUpload } = await import('../../../support/mocks/feed/sample-stories-api');
  return {
    ...actual,
    sendStoryFile: async (input: Parameters<typeof StoryUpload.sendStoryFile>[0]) => {
      input.onProgress('uploading', 100);
      return addSampleUpload({
        kind: input.kind,
        url: input.src,
        posterUrl: null,
        width: null,
        height: null,
        durationSeconds: input.durationSeconds === null ? null : Math.round(input.durationSeconds),
        sizeBytes: input.file.size,
      }).id;
    },
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/feed',
  useSearchParams: () => new URLSearchParams(),
}));

const copy = messages.Feed.Stories;
const INITIAL_FEED = useFeedStore.getState();
const HOUR = 3_600_000;

function wrap(children: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function story(id: string, ownerId: string, minutesAgo: number, extra: Partial<MockStory> = {}) {
  const postedAt = Date.now() - minutesAgo * 60_000;
  return {
    id,
    ownerId,
    kind: 'photo',
    url: `/${id}.jpg`,
    posterUrl: null,
    width: null,
    height: null,
    durationSeconds: null,
    text: '',
    postedAt: new Date(postedAt).toISOString(),
    expiresAt: new Date(postedAt + 24 * HOUR).toISOString(),
    ...extra,
  } satisfies MockStory;
}

/** The sample API, kept so a test can see what it holds. */
function useApi(stories: readonly MockStory[] = sampleStories()): StoriesApi {
  const api = createSampleStoriesApi(stories);
  resetStoriesApi(api);
  return api;
}

beforeEach(() => {
  seedSampleFeed();
  useFeedStore.setState(INITIAL_FEED, true);
  useFeedStore.setState({ myPosts: MY_POSTS });
  useStoryUi.setState({ overlay: null });
  notifySuccess.mockClear();
  notifyError.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  resetStoriesApi();
});

describe('story steps', () => {
  it('starts at the first unseen story, or the first when all are seen', () => {
    expect(firstUnseenIndex([{ isSeen: true }, { isSeen: false }])).toBe(1);
    expect(firstUnseenIndex([{ isSeen: true }])).toBe(0);
  });

  it('moves through stories, then people, then closes', () => {
    expect(nextStep({ person: 0, story: 0 }, 2, 2)).toEqual({ kind: 'story', story: 1 });
    expect(nextStep({ person: 0, story: 1 }, 2, 2)).toEqual({ kind: 'person', person: 1 });
    expect(nextStep({ person: 1, story: 0 }, 1, 2)).toEqual({ kind: 'close' });
    expect(previousStep({ person: 1, story: 0 })).toEqual({ kind: 'person', person: 0 });
    expect(previousStep({ person: 0, story: 0 })).toEqual({ kind: 'restart' });
  });

  it('says the time left in hours, then minutes', () => {
    const now = Date.parse('2026-12-19T10:00:00Z');
    expect(storyTimeLeft('2026-12-19T15:30:00Z', now)).toEqual({ unit: 'hours', count: 5 });
    expect(storyTimeLeft('2026-12-19T10:20:00Z', now)).toEqual({ unit: 'minutes', count: 20 });
  });
});

describe('stories, partners only', () => {
  const people = new Map([
    [ME_ID, 'you'],
    ['partner', 'partner'],
    ['stranger', 'none'],
    ['blocked', 'partner'],
    ['muted', 'partner'],
  ] as const);
  const api = () =>
    createMockStoriesApi({
      meId: ME_ID,
      person: (id) => {
        const relationship = people.get(id as never);
        return relationship
          ? {
              id,
              fullName: id,
              initials: 'AB',
              avatarUrl: null,
              profession: '',
              exam: '',
              relationship,
            }
          : undefined;
      },
      isPartner: (id) => people.get(id as never) === 'partner',
      isBlocked: (id) => id === 'blocked',
      isMuted: (id) => id === 'muted',
      upload: (id) =>
        id === 'long'
          ? {
              id,
              kind: 'video',
              url: '/v.mp4',
              posterUrl: null,
              width: null,
              height: null,
              durationSeconds: 75,
              sizeBytes: 1,
            }
          : undefined,
      stories: [
        story('p1', 'partner', 10),
        story('s1', 'stranger', 10),
        story('b1', 'blocked', 10),
        story('m1', 'muted', 10),
        story('old', 'partner', 25 * 60),
        story('mine', ME_ID, 5, { viewedBy: ['partner', 'blocked'] }),
      ],
    });

  it('shows only partners’ live stories in the row, never strangers, blocked or muted people', async () => {
    const tray = await api().tray();
    expect(tray.people.map((entry) => entry.person.id)).toEqual(['partner']);
    expect(tray.people[0]?.storyCount).toBe(1);
    expect(tray.mine.storyCount).toBe(1);
  });

  it('keeps strangers’ and blocked people’s stories out of reach, but a muted partner’s profile shows them', async () => {
    const stories = api();
    await expect(stories.personStories('stranger')).rejects.toMatchObject({ status: 404 });
    await expect(stories.personStories('blocked')).rejects.toMatchObject({ status: 404 });
    await expect(stories.markViewed('s1')).rejects.toMatchObject({ status: 404 });
    expect((await stories.personStories('muted')).stories).toHaveLength(1);
  });

  it('lists who saw your story, leaving blocked people out, and refuses reports of your own', async () => {
    const stories = api();
    const viewers = await stories.viewers('mine');
    expect(viewers.items.map((item) => item.person.id)).toEqual(['partner']);
    await expect(stories.report('mine', { reason: 'spam' })).rejects.toMatchObject({ status: 403 });
    await expect(stories.viewers('p1')).rejects.toMatchObject({ status: 404 });
  });

  it('refuses videos over 60 seconds', async () => {
    await expect(api().create({ uploadId: 'long' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('Stories row', () => {
  it('shows Your story first, then partners with new stories before seen ones', async () => {
    useApi();
    wrap(<StoriesTray isPostingBlocked={false} onPostingBlocked={vi.fn()} />);
    const list = screen.getByRole('list', { name: copy.tray.listLabel });
    await screen.findByRole('button', { name: 'Watch Chidi Okafor’s story, new' });
    const names = [...list.querySelectorAll('button')].map((button) =>
      button.getAttribute('aria-label'),
    );
    expect(names).toEqual([
      copy.tray.addStory,
      'Watch Chidi Okafor’s story, new',
      'Watch Rahul Patel’s story, new',
      'Watch Sarah Kelly’s story',
    ]);
    expect(list.querySelectorAll('[data-story-ring="unseen"]')).toHaveLength(2);
    expect(list.querySelectorAll('[data-story-ring="seen"]')).toHaveLength(1);
  });

  it('explains why you can’t add a story while posting is closed', async () => {
    useApi();
    const onBlocked = vi.fn();
    wrap(<StoriesTray isPostingBlocked onPostingBlocked={onBlocked} />);
    fireEvent.click(screen.getByRole('button', { name: copy.tray.addStory }));
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(useStoryUi.getState().overlay).toBeNull();
  });

  it('leaves out a partner you blocked', async () => {
    useApi();
    useFeedStore.setState({ blocked: { 'chidi-okafor': true } });
    wrap(<StoriesTray isPostingBlocked={false} onPostingBlocked={vi.fn()} />);
    await screen.findByRole('button', { name: 'Watch Rahul Patel’s story, new' });
    expect(screen.queryByRole('button', { name: /Chidi Okafor/ })).toBeNull();
  });
});

describe('Story viewer', () => {
  it('plays a partner’s stories, marks them seen, moves on with the arrows and closes with Escape', async () => {
    const api = useApi();
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer(['chidi-okafor', 'rahul-patel'], 'chidi-okafor'));
    const dialog = await screen.findByRole('dialog', { name: 'Chidi Okafor' });
    expect(screen.getByText('Story 1 of 2')).toBeTruthy();
    expect(screen.getByText('Physics notes for tonight')).toBeTruthy();
    await waitFor(async () =>
      expect((await api.personStories('chidi-okafor')).stories[0]?.isSeen).toBe(true),
    );
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(screen.getByText('Story 2 of 2')).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(await screen.findByRole('dialog', { name: 'Rahul Patel' })).toBeTruthy();
    expect(useStoryUi.getState().overlay).toMatchObject({ kind: 'viewer', index: 1 });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Rahul Patel' }), { key: 'Escape' });
    expect(useStoryUi.getState().overlay).toBeNull();
  });

  it('moves on by itself after five seconds, and holds still while paused', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    useApi();
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer(['chidi-okafor'], 'chidi-okafor'));
    await screen.findByText('Story 1 of 2');
    fireEvent.click(screen.getByRole('button', { name: copy.viewer.pause }));
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByText('Story 1 of 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy.viewer.play }));
    act(() => vi.advanceTimersByTime(5200));
    expect(screen.getByText('Story 2 of 2')).toBeTruthy();
    act(() => vi.advanceTimersByTime(5200));
    expect(useStoryUi.getState().overlay).toBeNull();
  });

  it('closes with a swipe down', async () => {
    useApi();
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer(['chidi-okafor'], 'chidi-okafor'));
    await screen.findByText('Story 1 of 2');
    const stage = screen.getByTestId('story-stage');
    fireEvent.touchStart(stage, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 105, clientY: 260 }] });
    expect(useStoryUi.getState().overlay).toBeNull();
  });

  it('reports a partner’s story', async () => {
    const api = createSampleStoriesApi();
    resetStoriesApi(api);
    const report = vi.spyOn(api, 'report');
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer(['sarah-kelly'], 'sarah-kelly'));
    await screen.findByText('Library until six');
    expect(screen.queryByRole('button', { name: copy.viewer.delete })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Reply to Sarah Kelly’s story' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy.viewer.report }));
    fireEvent.click(screen.getByRole('radio', { name: messages.Feed.Report.reasons.spam }));
    fireEvent.click(screen.getByRole('button', { name: messages.Feed.Report.send }));
    await waitFor(() => expect(report).toHaveBeenCalledWith('story-sarah-1', { reason: 'spam' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledTimes(1));
  });

  it('shows who saw your own story and deletes it', async () => {
    const mine = story('mine-1', ME_ID, 30, { viewedBy: ['chidi-okafor'], text: 'Revision day' });
    const api = useApi([...sampleStories(), mine]);
    wrap(<StoryViewerOverlay />);
    act(() => useStoryUi.getState().openViewer([ME_ID], ME_ID));
    await screen.findByText('Revision day');
    expect(screen.queryByRole('button', { name: copy.viewer.report })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Seen by 1 partner' }));
    expect(await screen.findByText('Chidi Okafor')).toBeTruthy();
    const seenBy = screen.getByRole('dialog', { name: copy.viewers.title });
    fireEvent.click(within(seenBy).getByRole('button', { name: copy.viewers.close }));
    fireEvent.click(screen.getByRole('button', { name: copy.viewer.delete }));
    fireEvent.click(screen.getByRole('button', { name: copy.deleteDialog.confirm }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledTimes(1));
    expect((await api.personStories(ME_ID)).stories).toHaveLength(0);
  });
});

describe('New story', () => {
  const realCreate = URL.createObjectURL;
  const realRevoke = URL.revokeObjectURL;
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:story-photo');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
  });

  function choose(file: File) {
    fireEvent.change(screen.getByTestId('story-file'), { target: { files: [file] } });
  }

  it('previews a photo, adds words and shares it', async () => {
    const api = useApi();
    const onClose = vi.fn();
    wrap(<StoryCreateDialog open onClose={onClose} />);
    expect(screen.getByRole('button', { name: copy.create.choose })).toBeTruthy();
    choose(new File(['x'], 'notes.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('figure', { name: copy.create.preview })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(copy.create.textLabel), {
      target: { value: 'Mock oral at six' },
    });
    expect(screen.getByText('Mock oral at six')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy.create.share }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const mine = (await api.personStories(ME_ID)).stories;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject<Partial<ApiStory>>({ text: 'Mock oral at six', kind: 'photo' });
    expect(notifySuccess).toHaveBeenCalledTimes(1);
  });

  it('refuses a file that is not a photo or video', async () => {
    useApi();
    wrap(<StoryCreateDialog open onClose={vi.fn()} />);
    choose(new File(['x'], 'notes.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText(copy.create.wrongType)).toBeTruthy();
  });

  it('offers Retry when sharing fails, and shares on the second go', async () => {
    const api = useApi();
    const create = vi.spyOn(api, 'create').mockRejectedValueOnce(new Error('offline'));
    const onClose = vi.fn();
    wrap(<StoryCreateDialog open onClose={onClose} />);
    choose(new File(['x'], 'notes.jpg', { type: 'image/jpeg' }));
    fireEvent.click(await screen.findByRole('button', { name: copy.create.share }));
    expect(await screen.findByText(copy.create.failed)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy.create.retry }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe('Profile story ring', () => {
  it('rings a partner with new stories and plays them', async () => {
    useApi();
    wrap(
      <ProfileStoryRing
        person={{ id: 'chidi-okafor', name: 'Chidi Okafor', relationship: 'partner' }}
      >
        <span>photo</span>
      </ProfileStoryRing>,
    );
    const ring = await screen.findByRole('button', { name: 'View Chidi Okafor’s story, new' });
    expect(ring.getAttribute('data-story-ring')).toBe('unseen');
    fireEvent.click(ring);
    expect(useStoryUi.getState().overlay).toMatchObject({
      kind: 'viewer',
      personIds: ['chidi-okafor'],
    });
  });

  it('shows a grey ring once every story is seen', async () => {
    useApi();
    wrap(
      <ProfileStoryRing
        person={{ id: 'sarah-kelly', name: 'Sarah Kelly', relationship: 'partner' }}
      >
        <span>photo</span>
      </ProfileStoryRing>,
    );
    const ring = await screen.findByRole('button', { name: 'View Sarah Kelly’s story' });
    expect(ring.getAttribute('data-story-ring')).toBe('seen');
  });

  it('never asks for the stories of someone who is not a partner', async () => {
    const api = useApi([...sampleStories(), story('x1', 'ifeoma-nwosu', 5)]);
    const personStories = vi.spyOn(api, 'personStories');
    wrap(
      <ProfileStoryRing person={{ id: 'ifeoma-nwosu', name: 'Ifeoma Nwosu', relationship: 'none' }}>
        <span>photo</span>
      </ProfileStoryRing>,
    );
    expect(screen.getByText('photo')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(personStories).not.toHaveBeenCalled();
  });
});
