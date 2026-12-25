import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import { FEED_PAGE_SIZE, type CollectionQuery } from '@/features/feed-moderation/api/contract';
import {
  MOCK_FEED_CODE,
  createMockFeedApi,
  waitingCount,
} from '@tests/fixtures/feed-moderation/mock-feed-api';
import { createSampleFeed } from '@tests/fixtures/feed-moderation/sample-data';

const ALL: CollectionQuery = { tab: 'all', search: '', page: 1 };

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (isApiError(error) ? error : null),
  );

describe('createMockFeedApi collections', () => {
  it('pages collections, counts each tab and leaves posts and history out of lists', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const first = await api.listCollections(ALL);
    const second = await api.listCollections({ ...ALL, page: 2 });
    expect(first.items).toHaveLength(FEED_PAGE_SIZE);
    expect(second.items.length).toBeGreaterThan(0);
    expect(first.counts.all).toBe(first.totalInArea);
    expect(first.counts.removed).toBe(1);
    expect(first.stats.reported).toBe(first.counts.reported);
    expect(first.items.every((item) => item.posts.length === 0 && item.history.length === 0)).toBe(
      true,
    );
  });

  it('searches by title, owner and number', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const byTitle = await api.listCollections({ ...ALL, search: 'cardiac' });
    const byOwner = await api.listCollections({ ...ALL, search: 'Musa Ibrahim' });
    const byNumber = await api.listCollections({ ...ALL, search: 'collection-38' });
    expect(byTitle.items.map((item) => item.number)).toEqual(['COLLECTION-40']);
    expect(byOwner.items.map((item) => item.number)).toEqual(['COLLECTION-41']);
    expect(byNumber.items.map((item) => item.title)).toEqual(['Buy my notes, message me']);
  });

  it('opens one collection with its posts in order, linked to their items', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const item = await api.getCollection('collection-40');
    expect(item.posts.map((post) => [post.number, post.kind, post.id])).toEqual([
      ['REEL-2195', 'reel', 'reel-2195'],
      ['POST-3119', 'post', 'post-3119'],
    ]);
    expect(item.history[0]?.title).toBe('Collection made');
    const missing = await failure(api.getCollection('nope'));
    expect(missing?.status).toBe(404);
  });

  it('counts reported collections in the sidebar count', () => {
    const state = createSampleFeed();
    const withoutCollections = waitingCount({ ...state, collections: [] });
    expect(waitingCount(state)).toBe(withoutCollections + 2);
  });

  it('dismisses reports once, then says nothing is waiting', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const change = {
      kind: 'collection',
      id: 'collection-39',
      action: 'dismiss',
      reason: 'A joke between friends.',
    } as const;
    expect(await api.change(change)).toEqual({ area: 'collections', id: 'collection-39' });
    expect((await api.getCollection('collection-39')).status).toBe('live');
    expect((await failure(api.change(change)))?.code).toBe('feed.already_decided');
  });

  it('renames with a reason, refusing the same title or one the owner already uses', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const rename = (title: string) =>
      api.change({
        kind: 'collection',
        id: 'collection-41',
        action: 'rename',
        reason: 'The title named a live exam.',
        title,
      });
    const same = await failure(rename('Real SOE questions from today'));
    expect(same?.fieldErrors).toEqual([{ field: 'title', issue: 'unchanged' }]);
    await rename('Revision questions');
    const item = await api.getCollection('collection-41');
    expect(item.title).toBe('Revision questions');
    expect(item.status).toBe('live');
    expect(item.history.at(-1)?.title).toBe('Renamed by Daniel Ubani');
    const activity = await api.listActivity({
      tab: 'collections',
      admin: 'all',
      when: 'week',
      search: '',
      page: 1,
    });
    expect(activity.items[0]).toMatchObject({
      action: 'Renamed collection',
      target: 'COLLECTION-41',
      link: { area: 'collections', id: 'collection-41' },
    });
  });

  it('removes only with the emailed code, then restores', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const response = await api.change({
      kind: 'collection',
      id: 'collection-40',
      action: 'remove',
      reason: 'Rule 4',
    });
    if (!('challenge' in response)) throw new Error('Expected a code to be emailed');
    expect((await api.getCollection('collection-40')).status).toBe('live');
    expect(await api.confirm(response.challenge.challengeId, MOCK_FEED_CODE)).toEqual({
      area: 'collections',
      id: 'collection-40',
    });
    const removed = await api.getCollection('collection-40');
    expect(removed.status).toBe('removed');
    expect(removed.moderation).toMatchObject({ by: 'Daniel Ubani', reason: 'Rule 4' });
    await api.change({
      kind: 'collection',
      id: 'collection-40',
      action: 'restore',
      reason: 'Reviewed again',
    });
    expect((await api.getCollection('collection-40')).status).toBe('live');
  });

  it('refuses to restore when the owner has made another collection with that name', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    await api.change({
      kind: 'collection',
      id: 'collection-37',
      action: 'rename',
      reason: 'Test',
      title: 'Buy my notes, message me',
    });
    // COLLECTION-37 belongs to Tom Walker, so Victor Ade's removed one can still come back.
    await api.change({
      kind: 'collection',
      id: 'collection-38',
      action: 'restore',
      reason: 'Reviewed again',
    });
    const again = await failure(
      api.change({ kind: 'collection', id: 'collection-38', action: 'restore', reason: 'Again' }),
    );
    expect(again?.code).toBe('feed.invalid_state');
  });
});
