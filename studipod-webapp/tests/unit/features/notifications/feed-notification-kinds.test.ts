import { describe, expect, it } from 'vitest';

import { NOTIFICATION_TYPES, PREFERENCE_GROUPS } from '@/features/notifications/api';
import {
  createMockNotificationsApi,
  sampleNotifications,
} from '../../../support/mocks/notifications/mock-notifications-api';
import { kindOf, matchesFilter, safeHref } from '@/features/notifications/lib/notification-kinds';
import {
  NOTIFICATION_ROWS,
  NOTIFICATION_SECTIONS,
  rowsIn,
} from '@/features/notifications/lib/notification-rows';
import messages from '@/i18n/messages/en-GB/notifications.json';

const FEED_ACTIVITY = ['feed.like', 'feed.comment', 'feed.reply', 'feed.comment-like'] as const;

const item = (type: string) => ({
  id: 'n',
  type,
  title: 't',
  body: 'b',
  href: '/feed/posts/p1',
  isUnread: false,
  createdAt: '2026-12-18T09:00:00.000Z',
  actor: null,
});

describe('feed activity notices', () => {
  it('are known types with their own settings group', () => {
    for (const type of FEED_ACTIVITY) expect(NOTIFICATION_TYPES).toContain(type);
    expect(PREFERENCE_GROUPS).toContain('feed');
  });

  it('show a heart for likes, a reply arrow for replies and never the plain bell', () => {
    expect(kindOf('feed.like')).toMatchObject({
      category: 'feed',
      icon: 'heart-filled',
      tile: 'bg-danger-bg',
    });
    expect(kindOf('feed.comment')).toMatchObject({ category: 'feed', icon: 'comment' });
    expect(kindOf('feed.reply')).toMatchObject({ category: 'feed', icon: 'reply' });
    expect(kindOf('feed.comment-like')).toMatchObject({
      category: 'feed',
      icon: 'heart-filled',
      tile: 'bg-danger-bg',
    });
    for (const type of FEED_ACTIVITY) {
      expect(kindOf(type).isRequest).toBeUndefined();
      expect(matchesFilter(item(type), 'feed')).toBe(true);
      expect(matchesFilter(item(type), 'messages')).toBe(false);
    }
  });

  it('open the post or the reel the API links to', () => {
    expect(safeHref('/feed/posts/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e')).toBe(
      '/feed/posts/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e',
    );
    expect(safeHref('/feed/reels?reel=r1')).toBe('/feed/reels?reel=r1');
    // Notices about a comment open at it.
    expect(safeHref('/feed/posts/p1?comment=c1')).toBe('/feed/posts/p1?comment=c1');
    expect(safeHref('/feed/reels?reel=r1&comment=c1')).toBe('/feed/reels?reel=r1&comment=c1');
  });

  it('come from the mock API with feed links, full names and no long dash', () => {
    const items = sampleNotifications(Date.parse('2026-12-18T12:00:00Z'));
    for (const type of FEED_ACTIVITY) {
      const found = items.find((entry) => entry.type === type);
      expect(found, type).toBeDefined();
      expect(found?.href.startsWith('/feed/')).toBe(true);
      expect(`${found?.title} ${found?.body}`).not.toContain('—');
    }
    expect(items.find((entry) => entry.type === 'feed.reply')?.title).toBe(
      'Rahul Patel replied to your comment',
    );
    expect(items.find((entry) => entry.type === 'feed.comment-like')).toMatchObject({
      title: 'Chidi Okafor liked your comment',
      href: '/feed/posts/post-ben-heart?comment=c1',
    });
  });
});

describe('Settings › Notifications for the feed', () => {
  it('lists likes, comments and replies in their own Feed section', () => {
    expect(NOTIFICATION_SECTIONS).toContain('feed');
    expect(rowsIn('feed').map((row) => row.id)).toEqual(['feedActivity']);
    const row = NOTIFICATION_ROWS.find((entry) => entry.id === 'feedActivity');
    expect(row).toMatchObject({ groups: ['feed'], always: [], never: ['email'] });
    const words = messages.Notifications.Preferences;
    expect(words.sections.feed).toBe('Feed');
    expect(words.rows.feedActivity.title).toBe('Likes, comments & replies');
    expect(JSON.stringify(words.rows.feedActivity)).not.toContain('—');
  });

  it('starts with feed activity changeable and never emailed in the mock', async () => {
    const preferences = await createMockNotificationsApi().preferences();
    expect(preferences.groups.find((entry) => entry.group === 'feed')).toEqual({
      group: 'feed',
      email: false,
      push: true,
      canChange: true,
    });
  });
});
