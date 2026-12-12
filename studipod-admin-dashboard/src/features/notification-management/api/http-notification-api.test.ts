import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  deliveryPageSchema,
  reminderRulesSchema,
  templateDetailSchema,
  templatePageSchema,
} from './contract';
import { createHttpNotificationApi } from './http-notification-api';

function setup(response: unknown = undefined) {
  const request = vi.fn().mockResolvedValue(response);
  const api = createHttpNotificationApi({ request } as unknown as HttpClient);
  return { api, request };
}

describe('createHttpNotificationApi', () => {
  it('lists templates by channel with the search and page', async () => {
    const { api, request } = setup();
    await api.listTemplates({ channel: 'inApp', search: '  booked ', page: 2 });
    const [path, options] = request.mock.calls[0]!;
    expect(path).toBe(
      'admin/notifications/templates?channel=inApp&search=booked&page=2&pageSize=8',
    );
    expect(options).toMatchObject({ method: 'GET', authenticated: true });
  });

  it('publishes, turns off and on, and sends a test on the documented paths', async () => {
    const { api, request } = setup();
    await api.publishTemplate('push', 'session.accepted', {
      title: 'Hi',
      body: 'Body',
      reason: 'Clearer wording',
    });
    await api.turnOff('email', 'candidate.session-booked', 'Too many emails');
    await api.turnOn('push', 'session.moved');
    await api.turnOn('push', 'session.moved', 'Back on');
    await api.sendTest('email', 'candidate.session-booked');
    const calls = request.mock.calls.map(([path, options]) => [path, options.method, options.body]);
    expect(calls).toEqual([
      [
        'admin/notifications/templates/push/session.accepted',
        'PUT',
        { title: 'Hi', body: 'Body', reason: 'Clearer wording' },
      ],
      [
        'admin/notifications/templates/email/candidate.session-booked/turn-off',
        'POST',
        { reason: 'Too many emails' },
      ],
      ['admin/notifications/templates/push/session.moved/turn-on', 'POST', {}],
      ['admin/notifications/templates/push/session.moved/turn-on', 'POST', { reason: 'Back on' }],
      ['admin/notifications/templates/email/candidate.session-booked/test', 'POST', undefined],
    ]);
  });

  it('leaves the channel out of the delivery log when all channels are shown', async () => {
    const { api, request } = setup();
    await api.listDeliveries({ status: 'failed', channel: 'all', search: '', page: 1 });
    await api.listDeliveries({ status: 'all', channel: 'push', search: 'Lena', page: 3 });
    await api.sendAgain('d 1');
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      'admin/notifications/deliveries?status=failed&page=1&pageSize=8',
      'admin/notifications/deliveries?status=all&channel=push&search=Lena&page=3&pageSize=8',
      'admin/notifications/deliveries/d%201/send-again',
    ]);
  });

  it('saves a reminder rule with its reason only when one is given', async () => {
    const { api, request } = setup();
    const session = {
      firstBefore: '24h',
      secondBefore: null,
      roomOpen: true,
      missedSession: true,
      ignoreQuietHours: false,
    } as const;
    await api.saveReminderRule('session', session, 'Fewer reminders');
    await api.saveReminderRule(
      'inactivity',
      { comeBack: true, comeBackAfterDays: 14, examDays: false },
      undefined,
    );
    expect(request.mock.calls.map(([path, options]) => [path, options.body])).toEqual([
      [
        'admin/notifications/reminder-rules/session',
        { settings: session, reason: 'Fewer reminders' },
      ],
      [
        'admin/notifications/reminder-rules/inactivity',
        { settings: { comeBack: true, comeBackAfterDays: 14, examDays: false } },
      ],
    ]);
  });
});

describe('notification schemas', () => {
  const admin = { id: 'adm_2', name: 'Kemi Adeyemi' };

  it('reads a template page and rejects an unknown channel', () => {
    const row = {
      key: 'session.accepted',
      channel: 'push',
      name: 'Session booked',
      sentWhen: 'A session is booked',
      group: 'sessions',
      sentLast7Days: 12,
      updatedAt: null,
      updatedBy: null,
      isEnabled: true,
      isAlwaysOn: false,
    };
    expect(
      templatePageSchema.parse({ items: [row], total: 1, page: 1, pageSize: 8 }).items[0]?.name,
    ).toBe('Session booked');
    expect(
      templatePageSchema.safeParse({
        items: [{ ...row, channel: 'sms' }],
        total: 1,
        page: 1,
        pageSize: 8,
      }).success,
    ).toBe(false);
  });

  it('only edits push and in-app wording', () => {
    const detail = {
      key: 'session.accepted',
      channel: 'inApp',
      name: 'Session booked',
      sentWhen: 'A session is booked',
      group: 'sessions',
      title: 'Booked',
      body: 'With {{partnerName}}',
      fields: [{ key: 'partnerName', label: 'partner name', example: 'Lena Petrov' }],
      limits: { title: 60, body: 140 },
      isEnabled: true,
      isAlwaysOn: false,
      sentLast7Days: 3,
      updatedAt: '2026-10-20T09:00:00.000Z',
      updatedBy: admin,
    };
    expect(templateDetailSchema.safeParse(detail).success).toBe(true);
    expect(templateDetailSchema.safeParse({ ...detail, channel: 'email' }).success).toBe(false);
  });

  it('reads the delivery log with its counts', () => {
    const page = deliveryPageSchema.parse({
      items: [
        {
          id: 'd1',
          shortId: 'msg_8e4058',
          key: 'session.accepted',
          name: 'Session booked',
          channel: 'email',
          user: { id: 'u1', shortId: 'usr_1', name: 'Lena Petrov' },
          status: 'failed',
          reason: 'provider-error',
          attempts: 3,
          lastTriedAt: '2026-12-12T07:21:00.000Z',
          createdAt: '2026-12-12T07:17:00.000Z',
          ref: { sessionId: 'ses_1' },
          canSendAgain: true,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 8,
      counts: { today: 8412, failedToday: 6 },
    });
    expect(page.counts.failedToday).toBe(6);
  });

  it('keeps billing settings it does not know yet', () => {
    const rules = reminderRulesSchema.parse({
      session: {
        firstBefore: '24h',
        secondBefore: '1h',
        roomOpen: true,
        missedSession: true,
        ignoreQuietHours: true,
        updatedAt: null,
        updatedBy: null,
      },
      inactivity: {
        comeBack: false,
        comeBackAfterDays: 14,
        examDays: false,
        updatedAt: null,
        updatedBy: null,
      },
      billing: { isLive: false, monthlyBefore: '3d' },
    });
    expect(rules.billing.monthlyBefore).toBe('3d');
    expect(
      reminderRulesSchema.safeParse({
        ...rules,
        session: { ...rules.session, firstBefore: '3h' },
      }).success,
    ).toBe(false);
  });
});
