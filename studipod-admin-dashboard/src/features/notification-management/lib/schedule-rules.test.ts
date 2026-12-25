import { describe, expect, it } from 'vitest';

import { DIGESTS_RULE_DEFAULTS, SETUP_RULE_DEFAULTS } from '../api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';
import { digestsChanges, hourLabel, setupChanges, setupProblems } from './rules';

describe('getting started rule', () => {
  it('accepts the defaults', () => {
    expect(setupProblems(SETUP_RULE_DEFAULTS)).toEqual({});
  });

  it('needs each second reminder after its first', () => {
    expect(
      setupProblems({
        ...SETUP_RULE_DEFAULTS,
        finishSetupFirstHours: 72,
        finishSetupSecondDays: 3,
      }),
    ).toEqual({ finishSetupSecondDays: 'Must be later than the first reminder.' });
    expect(
      setupProblems({
        ...SETUP_RULE_DEFAULTS,
        availabilityFirstDays: 7,
        availabilitySecondDays: 7,
      }),
    ).toEqual({ availabilitySecondDays: 'Must be later than the first reminder.' });
  });

  it('lists what changed in words', () => {
    expect(
      setupChanges(SETUP_RULE_DEFAULTS, {
        ...SETUP_RULE_DEFAULTS,
        finishSetupFirstHours: 48,
        sendAtHour: 10,
        availabilityNudge: false,
      }),
    ).toEqual([
      {
        label: 'First finish setting up reminder',
        from: '24 hours after sign-up',
        to: '48 hours after sign-up',
      },
      { label: 'Study days reminders', from: 'On', to: 'Off' },
      { label: 'Sent from', from: '9:00 AM', to: '10:00 AM' },
    ]);
    expect(hourLabel(7)).toBe('7:00 AM');
  });
});

describe('updates rule', () => {
  it('lists what changed', () => {
    expect(
      digestsChanges(DIGESTS_RULE_DEFAULTS, { ...DIGESTS_RULE_DEFAULTS, newExamsPush: true }),
    ).toEqual([{ label: 'New exams by push', from: 'Off', to: 'On' }]);
  });
});

describe('mock API rules', () => {
  it('returns the new rules with their defaults', async () => {
    const api = createMockNotificationApi({ latencyMs: 0 });
    const rules = await api.getReminderRules();
    expect(rules.setup).toMatchObject({ ...SETUP_RULE_DEFAULTS, updatedAt: null });
    expect(rules.digests).toMatchObject({ ...DIGESTS_RULE_DEFAULTS, updatedAt: null });
  });

  it('refuses out-of-range timings and a second reminder before the first', async () => {
    const api = createMockNotificationApi({ latencyMs: 0 });
    await expect(
      api.saveReminderRule('setup', { ...SETUP_RULE_DEFAULTS, sendAtHour: 5 }, undefined),
    ).rejects.toMatchObject({ code: 'common.validation_failed' });
    await expect(
      api.saveReminderRule(
        'setup',
        { ...SETUP_RULE_DEFAULTS, availabilityFirstDays: 7, availabilitySecondDays: 3 },
        undefined,
      ),
    ).rejects.toMatchObject({
      code: 'notifications.reminder_order',
      meta: { field: 'availabilitySecondDays' },
    });
  });

  it('lists the new messages in Templates', async () => {
    const api = createMockNotificationApi({ latencyMs: 0 });
    const page = await api.listTemplates({ channel: 'push', page: 1, search: 'weekly' });
    expect(page.items.map((item) => item.key)).toContain('account.weekly-summary');
  });
});
