import { afterEach, describe, expect, it, vi } from 'vitest';

import { NOTIFICATION_TYPES, PREFERENCE_GROUPS } from '@/features/notifications/api';
import {
  createMockNotificationsApi,
  sampleNotifications,
} from '../../../support/mocks/notifications/mock-notifications-api';
import { kindOf, matchesFilter } from '@/features/notifications/lib/notification-kinds';
import { joinSessionRoom, roomJoinPath } from '@/features/sessions/api/room-api';

const EVENTS = [
  'group.removed',
  'group.made-moderator',
  'group.no-longer-moderator',
  'group.made-owner',
  'group.deleted',
  'group.member-joined',
  'group.mention',
  'session.partner-waiting',
  'partner.request-expiring',
  'message.reaction',
] as const;

const item = (type: string) => ({
  id: 'n',
  type,
  title: 't',
  body: 'b',
  href: '/',
  isUnread: false,
  createdAt: '2026-12-16T09:00:00.000Z',
  actor: null,
});

describe('notices about things people do', () => {
  it('are known types, with Study groups after Messages in Settings', () => {
    for (const type of EVENTS) expect(NOTIFICATION_TYPES).toContain(type);
    expect(PREFERENCE_GROUPS.indexOf('groups')).toBe(PREFERENCE_GROUPS.indexOf('messages') + 1);
  });

  it('each have their own icon and never fall back to the plain bell', () => {
    expect(kindOf('group.removed')).toMatchObject({ category: 'groups', icon: 'logout' });
    expect(kindOf('group.made-moderator')).toMatchObject({ category: 'groups', icon: 'groups' });
    expect(kindOf('group.made-owner')).toMatchObject({ category: 'groups', icon: 'sparkle' });
    expect(kindOf('group.deleted')).toMatchObject({
      category: 'groups',
      icon: 'trash',
      tile: 'bg-danger-bg',
    });
    expect(kindOf('group.member-joined')).toMatchObject({ category: 'groups', icon: 'user' });
    expect(kindOf('group.mention')).toMatchObject({ category: 'messages', icon: 'groups' });
    expect(kindOf('message.reaction')).toMatchObject({ category: 'messages', icon: 'sparkle' });
    expect(kindOf('session.partner-waiting')).toMatchObject({
      category: 'sessions',
      icon: 'video',
    });
    expect(kindOf('partner.request-expiring')).toMatchObject({ isRequest: true, icon: 'clock' });
    for (const type of EVENTS) expect(kindOf(type).category).not.toBe('other');
  });

  it('file groups, mentions and reactions under Messages and partner waiting under Sessions', () => {
    for (const type of ['group.deleted', 'group.mention', 'message.reaction']) {
      expect(matchesFilter(item(type), 'messages')).toBe(true);
    }
    expect(matchesFilter(item('session.partner-waiting'), 'sessions')).toBe(true);
    expect(matchesFilter(item('partner.request-expiring'), 'requests')).toBe(true);
    expect(matchesFilter(item('group.member-joined'), 'requests')).toBe(false);
  });

  it('come from the mock API with app links, full names and no long dash', async () => {
    const items = sampleNotifications(Date.parse('2026-12-16T12:00:00Z'));
    for (const type of EVENTS) {
      const found = items.find((entry) => entry.type === type);
      expect(found, type).toBeDefined();
      expect(found?.href.startsWith('/')).toBe(true);
      expect(`${found?.title} ${found?.body}`).not.toContain('—');
    }
    expect(items.find((entry) => entry.type === 'message.reaction')?.title).toBe(
      'Maya Thompson and 1 other reacted to your message',
    );
    expect(items.find((entry) => entry.type === 'group.removed')?.href).toBe('/groups');
    const preferences = await createMockNotificationsApi().preferences();
    expect(preferences.groups.find((entry) => entry.group === 'groups')).toMatchObject({
      canChange: true,
    });
  });
});

describe('joining the session room', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('builds the API path and does nothing without the real API', async () => {
    expect(roomJoinPath('s 1')).toBe('/sessions/s%201/room/join');
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    await expect(joinSessionRoom('s1')).resolves.toBeNull();
  });
});
