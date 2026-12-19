import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import type { FeedChange } from './contract';
import { createHttpFeedApi } from './http-feed-api';

function setup(response: unknown = undefined) {
  const request = vi.fn().mockResolvedValue(response);
  const api = createHttpFeedApi({ request } as unknown as HttpClient);
  return { api, request };
}

describe('createHttpFeedApi', () => {
  it('lists posts with the kind, tab, filters, search and page', async () => {
    const { api, request } = setup();
    await api.listContent({
      kind: 'post',
      tab: 'reported',
      sharedWith: 'gb-final-frca',
      posted: 'week',
      search: '  live exam ',
      page: 2,
    });
    const [path, options] = request.mock.calls[0]!;
    expect(path).toBe(
      'admin/feed/content?kind=post&tab=reported&sharedWith=gb-final-frca&posted=week&q=live+exam&page=2&pageSize=8',
    );
    expect(options).toMatchObject({ method: 'GET', authenticated: true });
  });

  it('leaves the search out when it is empty', async () => {
    const { api, request } = setup();
    await api.listActivity({ tab: 'all', admin: 'all', when: 'week', search: '   ', page: 1 });
    expect(request.mock.calls[0]![0]).toBe(
      'admin/feed/activity?tab=all&admin=all&when=week&page=1&pageSize=8',
    );
  });

  it('reads the other lists and items from their documented paths', async () => {
    const { api, request } = setup();
    await api.getSummary();
    await api.getFilters();
    await api.listComments({ tab: 'all', where: 'reel', posted: 'any', search: '', page: 1 });
    await api.listPhotos({
      tab: 'noDescription',
      sharedWith: 'everyone',
      posted: 'any',
      search: '',
      page: 1,
    });
    await api.listAccess({ tab: 'ended', exam: 'all', ends: 'month', search: '', page: 3 });
    await api.getContent('post 1', 'reel');
    await api.getComment('c1');
    await api.getPhoto('p1');
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      'admin/feed/summary',
      'admin/feed/filters',
      'admin/feed/comments?tab=all&where=reel&posted=any&page=1&pageSize=8',
      'admin/feed/photos?tab=noDescription&sharedWith=everyone&posted=any&page=1&pageSize=8',
      'admin/feed/posting-access?tab=ended&exam=all&ends=month&page=3&pageSize=8',
      'admin/feed/content/post%201?kind=reel',
      'admin/feed/comments/c1',
      'admin/feed/photos/p1',
    ]);
  });

  it('sends every change to its endpoint with its body', async () => {
    const { api, request } = setup();
    const changes: Array<[FeedChange, string, Record<string, unknown>]> = [
      [
        { kind: 'content', id: 'p1', action: 'hide', reason: 'Rule 4' },
        'content/p1/hide',
        { reason: 'Rule 4' },
      ],
      [
        { kind: 'content', id: 'p1', action: 'restore', reason: 'Fine on appeal' },
        'content/p1/restore',
        { reason: 'Fine on appeal' },
      ],
      [
        { kind: 'content', id: 'p1', action: 'commentsOff', reason: '' },
        'content/p1/comments-off',
        { reason: '' },
      ],
      [
        { kind: 'comment', id: 'c1', action: 'dismiss', reason: 'Fine' },
        'comments/c1/dismiss',
        { reason: 'Fine' },
      ],
      [
        { kind: 'photo', id: 'f1', action: 'askDescription', reason: '' },
        'photos/f1/ask-description',
        { reason: '' },
      ],
      [
        {
          kind: 'decide',
          area: 'reels',
          id: 'r1',
          decision: 'hide',
          tellAuthor: false,
          reason: 'Why',
        },
        'content/r1/decision',
        { decision: 'hide', tellAuthor: false, reason: 'Why' },
      ],
      [
        {
          kind: 'decide',
          area: 'photos',
          id: 'f1',
          decision: 'remove',
          tellAuthor: true,
          reason: 'Why',
        },
        'photos/f1/decision',
        { decision: 'remove', tellAuthor: true, reason: 'Why' },
      ],
      [
        { kind: 'pause', personId: 'u1', days: 14, reason: 'Repeat' },
        'posting-access',
        { personId: 'u1', days: 14, reason: 'Repeat' },
      ],
      [
        { kind: 'changeEnd', accessId: 'a1', until: '2027-01-02T12:00:00.000Z', reason: 'Appeal' },
        'posting-access/a1/end-date',
        { until: '2027-01-02T12:00:00.000Z', reason: 'Appeal' },
      ],
      [
        { kind: 'restoreAccess', accessId: 'a1', reason: 'Appeal' },
        'posting-access/a1/restore',
        { reason: 'Appeal' },
      ],
    ];
    for (const [change] of changes) await api.change(change);
    changes.forEach(([, path, body], index) => {
      const [sent, options] = request.mock.calls[index]!;
      expect(sent).toBe(`admin/feed/${path}`);
      expect(options).toMatchObject({ method: 'POST', authenticated: true, body });
    });
  });

  it('confirms and resends codes', async () => {
    const { api, request } = setup();
    await api.confirm('ch 1', '123456');
    await api.resend('ch 1');
    expect(request.mock.calls[0]).toEqual([
      'admin/feed/challenges/ch%201/confirm',
      expect.objectContaining({ method: 'POST', body: { code: '123456' } }),
    ]);
    expect(request.mock.calls[1]![0]).toBe('admin/feed/challenges/ch%201/resend');
  });

  it('lists, opens and changes collections at their documented paths', async () => {
    const { api, request } = setup({ area: 'collections', id: 'c 1' });
    await api.listCollections({ tab: 'reported', search: ' soe ', page: 2 });
    await api.getCollection('c 1').catch(() => null);
    await api.change({
      kind: 'collection',
      id: 'c 1',
      action: 'rename',
      reason: 'Named a live exam',
      title: 'Revision notes',
    });
    await api.change({ kind: 'collection', id: 'c 1', action: 'remove', reason: 'Rule 4' });
    const calls = request.mock.calls.map(([path, options]) => [path, options.body]);
    expect(calls).toEqual([
      ['admin/feed/collections?tab=reported&q=soe&page=2&pageSize=8', undefined],
      ['admin/feed/collections/c%201', undefined],
      [
        'admin/feed/collections/c%201/rename',
        { reason: 'Named a live exam', title: 'Revision notes' },
      ],
      ['admin/feed/collections/c%201/remove', { reason: 'Rule 4' }],
    ]);
  });

  it('lists, opens and changes stories at their documented paths', async () => {
    const { api, request } = setup({ area: 'stories', id: 's 1' });
    await api.listStories({ tab: 'removed', search: ' musa ', page: 3 });
    await api.getStory('s 1').catch(() => null);
    await api.change({ kind: 'story', id: 's 1', action: 'dismiss', reason: 'Fine' });
    await api.change({ kind: 'story', id: 's 1', action: 'remove', reason: 'Rule 4' });
    await api.change({ kind: 'story', id: 's 1', action: 'restore', reason: 'Reviewed again' });
    const calls = request.mock.calls.map(([path, options]) => [path, options.body]);
    expect(calls).toEqual([
      ['admin/feed/stories?tab=removed&q=musa&page=3&pageSize=8', undefined],
      ['admin/feed/stories/s%201', undefined],
      ['admin/feed/stories/s%201/dismiss', { reason: 'Fine' }],
      ['admin/feed/stories/s%201/remove', { reason: 'Rule 4' }],
      ['admin/feed/stories/s%201/restore', { reason: 'Reviewed again' }],
    ]);
  });
});
