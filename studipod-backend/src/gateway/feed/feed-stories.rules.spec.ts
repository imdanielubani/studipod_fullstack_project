import type { FeedViewer } from './feed-context.service';
import { canSeeStoriesOf, groupByOwner, trayOrder, trayOwnersOf } from './feed-stories.rules';

const ME = 'me';
const viewer = (overrides: Partial<FeedViewer> = {}): FeedViewer => ({
  id: ME,
  isEmailVerified: true,
  examIds: [],
  partnerIds: new Set(['amara', 'kwame', 'lin']),
  requestedIds: new Set(),
  blockedIds: [],
  mutedIds: [],
  unfollowedIds: [],
  ...overrides,
});
const at = (hour: number) => new Date(Date.UTC(2026, 11, 18, hour));

describe('canSeeStoriesOf', () => {
  it('lets the owner and study partners see stories', () => {
    expect(canSeeStoriesOf(viewer(), ME)).toBe(true);
    expect(canSeeStoriesOf(viewer(), 'amara')).toBe(true);
  });

  it('hides stories from anyone who is not a partner', () => {
    expect(canSeeStoriesOf(viewer(), 'stranger')).toBe(false);
  });

  it('hides a partner’s stories across a block', () => {
    expect(canSeeStoriesOf(viewer({ blockedIds: ['amara'] }), 'amara')).toBe(false);
  });
});

describe('trayOwnersOf', () => {
  it('leaves out blocked, muted and unfollowed partners', () => {
    const owners = trayOwnersOf(
      viewer({ blockedIds: ['amara'], mutedIds: ['kwame'], unfollowedIds: [] }),
    );
    expect(owners).toEqual(['lin']);
  });
});

describe('groupByOwner and trayOrder', () => {
  it('counts stories and unseen ones per owner, keeping the newest time', () => {
    const groups = groupByOwner([
      { ownerId: 'amara', createdAt: at(8), isSeen: true },
      { ownerId: 'amara', createdAt: at(10), isSeen: false },
      { ownerId: 'kwame', createdAt: at(9), isSeen: true },
    ]);
    expect(groups).toEqual([
      { ownerId: 'amara', storyCount: 2, unseenCount: 1, latestAt: at(10) },
      { ownerId: 'kwame', storyCount: 1, unseenCount: 0, latestAt: at(9) },
    ]);
  });

  it('puts partners with unseen stories first, then the newest first', () => {
    const ordered = trayOrder([
      { ownerId: 'seen-new', storyCount: 1, unseenCount: 0, latestAt: at(12) },
      { ownerId: 'unseen-old', storyCount: 1, unseenCount: 1, latestAt: at(6) },
      { ownerId: 'unseen-new', storyCount: 2, unseenCount: 2, latestAt: at(11) },
      { ownerId: 'seen-old', storyCount: 1, unseenCount: 0, latestAt: at(5) },
    ]);
    expect(ordered.map((group) => group.ownerId)).toEqual([
      'unseen-new',
      'unseen-old',
      'seen-new',
      'seen-old',
    ]);
  });
});
