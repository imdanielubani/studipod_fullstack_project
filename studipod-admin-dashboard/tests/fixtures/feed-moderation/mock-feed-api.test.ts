import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import { FEED_PAGE_SIZE, type ContentQuery } from '@/features/feed-moderation/api/contract';
import { MOCK_FEED_CODE, createMockFeedApi } from '@tests/fixtures/feed-moderation/mock-feed-api';

const POSTS: ContentQuery = {
  kind: 'post',
  tab: 'all',
  sharedWith: 'all',
  posted: 'any',
  search: '',
  page: 1,
};

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (isApiError(error) ? error : null),
  );

describe('createMockFeedApi', () => {
  it('pages a list and counts every tab', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const first = await api.listContent(POSTS);
    const second = await api.listContent({ ...POSTS, page: 2 });
    expect(first.items).toHaveLength(FEED_PAGE_SIZE);
    expect(first.total).toBe(first.counts.all);
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
    expect(first.totalInArea).toBe(first.total);
  });

  it('removes a post only once the emailed code is confirmed', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const response = await api.change({
      kind: 'content',
      id: 'post-3121',
      action: 'remove',
      reason: 'Rule 4',
    });
    if (!('challenge' in response)) throw new Error('Expected a code');
    expect((await api.getContent('post-3121', 'post')).status).not.toBe('removed');

    const wrong = await failure(api.confirm(response.challenge.challengeId, '000000'));
    expect(wrong?.code).toBe('CODE_INCORRECT');
    expect(wrong?.meta).toEqual({ attemptsRemaining: 4 });

    const result = await api.confirm(response.challenge.challengeId, MOCK_FEED_CODE);
    expect(result).toEqual({ area: 'posts', id: 'post-3121' });
    expect((await api.getContent('post-3121', 'post')).status).toBe('removed');
    expect((await failure(api.confirm(response.challenge.challengeId, MOCK_FEED_CODE)))?.code).toBe(
      'CHALLENGE_EXPIRED',
    );
  });

  it('hides at once, and says when an item does not exist', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    expect(
      await api.change({ kind: 'content', id: 'post-3121', action: 'hide', reason: 'Rule 4' }),
    ).toEqual({ area: 'posts', id: 'post-3121' });
    expect((await failure(api.getContent('post-3121', 'reel')))?.status).toBe(404);
    expect((await failure(api.getPhoto('photo-0000')))?.status).toBe(404);
  });

  it('waits before sending another code', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const response = await api.change({
      kind: 'pause',
      personId: 'usr-ifeoma',
      days: 7,
      reason: 'x',
    });
    if (!('challenge' in response)) throw new Error('Expected a code');
    expect((await failure(api.resend(response.challenge.challengeId)))?.code).toBe(
      'RESEND_TOO_SOON',
    );
  });

  it('offers exams and administrators for the filters', async () => {
    const api = createMockFeedApi({ latencyMs: 0 });
    const filters = await api.getFilters();
    expect(filters.exams.length).toBeGreaterThan(0);
    expect(filters.exams.map((exam) => exam.name)).not.toContain('Everyone');
    expect(filters.admins.map((admin) => admin.fullName)).not.toContain('StudiPod');
  });
});
