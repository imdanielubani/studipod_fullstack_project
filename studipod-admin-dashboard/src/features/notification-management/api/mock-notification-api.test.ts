import { beforeEach, describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import type { NotificationApi } from './contract';
import { createMockNotificationApi } from './mock-notification-api';

let api: NotificationApi;

beforeEach(() => {
  api = createMockNotificationApi({ latencyMs: 0 });
});

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('Expected the request to fail');
}

describe('createMockNotificationApi templates', () => {
  it('lists each channel from the catalogue, eight to a page', async () => {
    const email = await api.listTemplates({ channel: 'email', search: '', page: 1 });
    const push = await api.listTemplates({ channel: 'push', search: '', page: 1 });
    const inApp = await api.listTemplates({ channel: 'inApp', search: '', page: 2 });
    expect(email.items).toHaveLength(8);
    expect(email.total).toBeGreaterThan(push.total);
    expect(push.items.every((row) => row.channel === 'push')).toBe(true);
    expect(inApp.items.some((row) => row.isAlwaysOn)).toBe(true);
    const second = await api.listTemplates({ channel: 'email', search: '', page: 2 });
    expect(second.items[0]?.key).not.toBe(email.items[0]?.key);
  });

  it('searches by name', async () => {
    const page = await api.listTemplates({ channel: 'push', search: 'moved', page: 1 });
    expect(page.items.map((row) => row.name)).toEqual(['Session moved']);
  });

  it('turns a message off and on, and keeps always-on messages on', async () => {
    await api.turnOff('push', 'session.moved', 'Too many pings');
    let page = await api.listTemplates({ channel: 'push', search: 'moved', page: 1 });
    expect(page.items[0]).toMatchObject({ isEnabled: false, updatedBy: { name: 'Daniel Ubani' } });
    await api.turnOn('push', 'session.moved');
    page = await api.listTemplates({ channel: 'push', search: 'moved', page: 1 });
    expect(page.items[0]?.isEnabled).toBe(true);

    const error = await errorOf(api.turnOff('inApp', 'moderation.notice', 'Not needed'));
    expect(error).toMatchObject({ status: 409, code: 'notifications.always_on' });
    const short = await errorOf(api.turnOff('push', 'session.moved', 'no'));
    expect(short.code).toBe('common.validation_failed');
  });

  it('sends tests by email only', async () => {
    expect(await api.sendTest('email', 'candidate.session-booked')).toEqual({
      sentTo: 'd••••@studipod.com',
    });
    const error = await errorOf(api.sendTest('push', 'session.accepted'));
    expect(error.code).toBe('notifications.test_email_only');
  });

  it('publishes wording and checks fields and length', async () => {
    const detail = await api.getTemplate('push', 'session.accepted');
    expect(detail.limits).toEqual({ title: 50, body: 120 });
    expect(detail.fields.map((field) => field.key)).toContain('partnerName');

    const unknown = await errorOf(
      api.publishTemplate('push', 'session.accepted', {
        title: 'Hi {{nickname}}',
        body: 'Body',
        reason: 'Testing fields',
      }),
    );
    expect(unknown).toMatchObject({
      code: 'notifications.unknown_field',
      meta: { field: 'title' },
    });

    const long = await errorOf(
      api.publishTemplate('push', 'session.accepted', {
        title: 'Booked',
        body: 'x'.repeat(121),
        reason: 'Testing length',
      }),
    );
    expect(long).toMatchObject({
      code: 'notifications.too_long',
      meta: { field: 'body', max: 120 },
    });

    const saved = await api.publishTemplate('push', 'session.accepted', {
      title: 'Booked with {{partnerName}}',
      body: 'See you at {{sessionTime}}.',
      reason: 'Shorter title',
    });
    expect(saved).toMatchObject({
      title: 'Booked with {{partnerName}}',
      updatedBy: { id: 'adm_1' },
    });
  });
});

describe('createMockNotificationApi deliveries', () => {
  it('lists newest first with today’s counts, and filters failed and by channel', async () => {
    const all = await api.listDeliveries({ status: 'all', channel: 'all', search: '', page: 1 });
    expect(all.items).toHaveLength(8);
    const times = all.items.map((row) => Date.parse(row.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(all.counts.failedToday).toBeGreaterThan(0);

    const failed = await api.listDeliveries({
      status: 'failed',
      channel: 'email',
      search: '',
      page: 1,
    });
    expect(failed.items.every((row) => row.status === 'failed' && row.channel === 'email')).toBe(
      true,
    );
  });

  it('sends a failed message again, and refuses one that can’t be', async () => {
    const failed = await api.listDeliveries({
      status: 'failed',
      channel: 'all',
      search: '',
      page: 1,
    });
    const resendable = failed.items.find(
      (row) => row.canSendAgain && row.user.name !== 'Kwame Asante',
    );
    const stuck = failed.items.find((row) => !row.canSendAgain);
    const row = await api.sendAgain(resendable!.id);
    expect(row).toMatchObject({ status: 'sending', attempts: resendable!.attempts + 1 });

    const error = await errorOf(api.sendAgain(stuck!.id));
    expect(error.code).toBe('notifications.not_resendable');
    const detail = await api.getDelivery(stuck!.id);
    expect(detail.why.length).toBeGreaterThan(0);
  });
});

describe('createMockNotificationApi reminder rules', () => {
  it('saves the session rule with a reason and in order', async () => {
    const rules = await api.getReminderRules();
    expect(rules.billing.isLive).toBe(false);
    const settings = {
      firstBefore: '24h',
      secondBefore: '30m',
      roomOpen: false,
      missedSession: true,
      ignoreQuietHours: true,
    } as const;

    const noReason = await errorOf(api.saveReminderRule('session', settings, undefined));
    expect(noReason.code).toBe('common.validation_failed');
    const saved = await api.saveReminderRule('session', settings, 'Later second reminder');
    expect(saved.session).toMatchObject({
      secondBefore: '30m',
      updatedBy: { name: 'Daniel Ubani' },
    });
  });

  it('saves inactivity without a reason', async () => {
    const saved = await api.saveReminderRule(
      'inactivity',
      { comeBack: true, comeBackAfterDays: 21, examDays: true },
      undefined,
    );
    expect(saved.inactivity).toMatchObject({ comeBack: true, comeBackAfterDays: 21 });
  });
});
