import { collectionStatus, collectionView } from './admin-feed-collection-views';
import type { CollectionRecord } from './admin-feed-collection-views';
import { UNKNOWN_PERSON, historyOf } from './admin-feed-views';
import { itemNumber, numberIn } from './admin-feed.constants';

const at = (iso: string) => new Date(iso);

const record = (overrides: Partial<CollectionRecord> = {}): CollectionRecord => ({
  id: 'c-1',
  number: 42,
  ownerId: 'u-1',
  title: 'Cardiology revision',
  status: 'LIVE',
  moderatedById: null,
  moderatedAt: null,
  moderationReason: null,
  createdAt: at('2026-12-17T08:00:00.000Z'),
  updatedAt: at('2026-12-17T08:00:00.000Z'),
  moderatedBy: null,
  reports: [],
  _count: { posts: 3 },
  ...overrides,
});

describe('collection views', () => {
  it('is reported while reports are open, live once handled, and removed when removed', () => {
    const open = [{ resolvedAt: null }];
    const handled = [{ resolvedAt: at('2026-12-17T09:00:00.000Z') }];
    expect(collectionStatus({ status: 'LIVE', reports: open })).toBe('reported');
    expect(collectionStatus({ status: 'LIVE', reports: handled })).toBe('live');
    expect(collectionStatus({ status: 'REMOVED', reports: open })).toBe('removed');
  });

  it('numbers it, counts its posts and marks an open report overdue after 4 hours', () => {
    const view = collectionView(
      record({
        reports: [
          {
            reason: 'Spam or advertising',
            note: 'Ads',
            createdAt: at('2026-12-17T08:00:00.000Z'),
            resolvedAt: null,
          },
        ],
      }),
      UNKNOWN_PERSON,
      at('2026-12-17T13:00:00.000Z'),
    );
    expect(view).toMatchObject({
      number: 'COLLECTION-42',
      status: 'reported',
      postCount: 3,
      reports: 1,
      isOverdue: true,
      moderation: null,
      posts: [],
      history: [],
    });
    expect(view.report?.notes).toEqual(['Ads']);
  });

  it('says who removed it only while it is removed', () => {
    const view = collectionView(
      record({
        status: 'REMOVED',
        moderatedAt: at('2026-12-17T10:00:00.000Z'),
        moderationReason: 'Names a patient.',
        moderatedBy: { id: 'a-1', firstName: 'Daniel', lastName: 'Ubani' },
      }),
      UNKNOWN_PERSON,
      at('2026-12-17T11:00:00.000Z'),
    );
    expect(view.moderation).toEqual({
      by: 'Daniel Ubani',
      at: '2026-12-17T10:00:00.000Z',
      reason: 'Names a patient.',
    });
  });

  it('starts the history with when it was made', () => {
    const [first] = historyOf('Collection', at('2026-12-17T08:00:00.000Z'), [], []);
    expect(first).toEqual({
      at: '2026-12-17T08:00:00.000Z',
      title: 'Collection made',
      detail: 'Shown on their profile at once.',
    });
  });

  it('finds collections by number', () => {
    expect(itemNumber('COLLECTION', 42)).toBe('COLLECTION-42');
    expect(numberIn('COLLECTION-42')).toBe(42);
    expect(numberIn('collection 42')).toBe(42);
  });
});
