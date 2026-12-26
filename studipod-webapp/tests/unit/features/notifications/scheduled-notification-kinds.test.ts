import { describe, expect, it } from 'vitest';

import { NOTIFICATION_TYPES, PREFERENCE_GROUPS } from '@/features/notifications/api';
import {
  createMockNotificationsApi,
  sampleNotifications,
} from '../../../support/mocks/notifications/mock-notifications-api';
import { kindOf, matchesFilter } from '@/features/notifications/lib/notification-kinds';

const SCHEDULED = [
  'account.finish-setup',
  'exam.countdown',
  'exam.tomorrow',
  'exam.request-added',
  'exam.request-declined',
  'account.availability-nudge',
  'partner.new-on-exam',
  'exam.new-in-directory',
  'account.weekly-summary',
] as const;

describe('scheduled reminders and digests', () => {
  it('are known notification types with the updates settings group', () => {
    for (const type of SCHEDULED) expect(NOTIFICATION_TYPES).toContain(type);
    expect(PREFERENCE_GROUPS).toContain('updates');
  });

  it('show reminders with the clock tile and updates with the brand tile', () => {
    expect(kindOf('account.finish-setup')).toMatchObject({ category: 'reminders', icon: 'user' });
    expect(kindOf('exam.countdown')).toMatchObject({ category: 'reminders', icon: 'calendar' });
    expect(kindOf('exam.tomorrow')).toMatchObject({ category: 'reminders', icon: 'calendar' });
    expect(kindOf('account.availability-nudge')).toMatchObject({
      category: 'reminders',
      icon: 'clock',
    });
    expect(kindOf('exam.request-added')).toMatchObject({
      category: 'account',
      icon: 'check-circle',
    });
    expect(kindOf('exam.request-declined')).toMatchObject({ category: 'account', icon: 'info' });
    expect(kindOf('partner.new-on-exam')).toMatchObject({
      category: 'partners',
      icon: 'search-user',
    });
    expect(kindOf('exam.new-in-directory')).toMatchObject({ category: 'account', icon: 'book' });
    expect(kindOf('account.weekly-summary')).toMatchObject({
      category: 'account',
      icon: 'sparkle',
    });
    for (const type of SCHEDULED) expect(kindOf(type).category).not.toBe('other');
  });

  it('file reminders under Sessions and updates under Account, never under Requests', () => {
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
    expect(matchesFilter(item('exam.countdown'), 'sessions')).toBe(true);
    expect(matchesFilter(item('account.weekly-summary'), 'account')).toBe(true);
    for (const type of SCHEDULED) expect(matchesFilter(item(type), 'requests')).toBe(false);
  });

  it('come from the mock API with app links, no person, full names and no long dash', async () => {
    const items = sampleNotifications(Date.parse('2026-12-16T12:00:00Z'));
    for (const type of SCHEDULED) {
      const found = items.find((entry) => entry.type === type);
      expect(found, type).toBeDefined();
      expect(found?.actor).toBeNull();
      expect(found?.href.startsWith('/')).toBe(true);
      expect(`${found?.title} ${found?.body}`).not.toContain('—');
    }
    expect(items.find((entry) => entry.type === 'account.finish-setup')?.href).toBe(
      '/onboarding/exam-days',
    );
    expect(items.find((entry) => entry.type === 'account.availability-nudge')?.href).toBe(
      '/availability',
    );
    const preferences = await createMockNotificationsApi().preferences();
    expect(preferences.groups.find((entry) => entry.group === 'updates')).toMatchObject({
      canChange: true,
    });
  });
});
