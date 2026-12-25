import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import { FEED_PAGE_SIZE, type StoryQuery } from '@/features/feed-moderation/api/contract';
import { MOCK_FEED_CODE, createMockFeedApi, waitingCount } from './mock-feed-api';
import { createSampleFeed } from '@tests/fixtures/feed-moderation/sample-data';

const ALL: StoryQuery = { tab: 'all', search: '', page: 1 };

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (isApiError(error) ? error : null),
  );

describe('createMockFeedApi stories', () => {
  it('pages stories, counts each tab and leaves history out of lists', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const first = await api.listStories(ALL);
    const second = await api.listStories({ ...ALL, page: 2 });
    expect(first.items).toHaveLength(FEED_PAGE_SIZE);
    expect(second.items).toHaveLength(2);
    expect(first.counts).toEqual({ all: 10, reported: 6, removed: 2 });
    expect(first.stats).toEqual({ today: 8, reported: 6, removed: 2, overdue: 1 });
    expect(first.items.every((item) => item.history.length === 0)).toBe(true);
  });

  it('searches by words, owner and number', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const byWords = await api.listStories({ ...ALL, search: 'flashcards' });
    const byOwner = await api.listStories({ ...ALL, search: 'Kevin Shaw' });
    const byNumber = await api.listStories({ ...ALL, search: 'story-54' });
    expect(byWords.items.map((item) => item.number)).toEqual(['STORY-53']);
    expect(byOwner.items.map((item) => item.number)).toEqual(['STORY-56']);
    expect(byNumber.items.map((item) => item.owner.fullName)).toEqual(['Victor Ade']);
  });

  it('opens one story with its history, and says when it is missing', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const item = await api.getStory('story-50');
    expect(item.status).toBe('expired');
    expect(item.history[0]?.title).toBe('Story shared');
    expect(item.history.at(-1)?.title).toBe('Expired');
    expect((await failure(api.getStory('nope')))?.status).toBe(404);
  });

  it('counts reported stories in the sidebar count', () => {
    const state = createSampleFeed();
    expect(waitingCount(state)).toBe(waitingCount({ ...state, stories: [] }) + 2);
  });

  it('dismisses reports once, then says nothing is waiting', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const change = { kind: 'story', id: 'story-56', action: 'dismiss', reason: 'Fine' } as const;
    expect(await api.change(change)).toEqual({ area: 'stories', id: 'story-56' });
    expect((await api.getStory('story-56')).status).toBe('live');
    expect((await failure(api.change(change)))?.code).toBe('feed.already_decided');
  });

  it('removes only with the emailed code, logs it, then restores', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const response = await api.change({
      kind: 'story',
      id: 'story-58',
      action: 'remove',
      reason: 'Rule 4',
    });
    if (!('challenge' in response)) throw new Error('Expected a code to be emailed');
    expect((await api.getStory('story-58')).status).toBe('reported');
    await api.confirm(response.challenge.challengeId, MOCK_FEED_CODE);
    const removed = await api.getStory('story-58');
    expect(removed.status).toBe('removed');
    expect(removed.moderation).toMatchObject({ by: 'Daniel Ubani', reason: 'Rule 4' });
    const activity = await api.listActivity({
      tab: 'stories',
      admin: 'all',
      when: 'week',
      search: '',
      page: 1,
    });
    expect(activity.items[0]).toMatchObject({
      action: 'Removed story',
      target: 'STORY-58',
      confirmedWithCode: true,
      link: { area: 'stories', id: 'story-58' },
    });
    await api.change({ kind: 'story', id: 'story-58', action: 'restore', reason: 'Again' });
    expect((await api.getStory('story-58')).status).toBe('live');
  });

  it('refuses to restore a story that ran out, or to remove an expired one', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const restore = await failure(
      api.change({ kind: 'story', id: 'story-49', action: 'restore', reason: 'Again' }),
    );
    expect(restore?.code).toBe('feed.invalid_state');
    expect(restore?.message).toBe('This story ran out, so nobody can see it any more.');
    const remove = await failure(
      api.change({ kind: 'story', id: 'story-50', action: 'remove', reason: 'Rule 4' }),
    );
    expect(remove?.code).toBe('feed.invalid_state');
  });
});
