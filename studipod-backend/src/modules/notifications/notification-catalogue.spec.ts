import {
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_KEYS,
  checkTemplate,
  deliveryKeyForEmail,
  getEntry,
  hrefFor,
  messagePreview,
  normalisePlaceholders,
  renderCopy,
  renderText,
} from './notification-catalogue';
import { TEMPLATE_LIMITS } from './notifications.constants';

describe('notification catalogue', () => {
  it('has the 21 contract keys, each once', () => {
    expect(NOTIFICATION_CATALOGUE.map((entry) => entry.key)).toEqual([...NOTIFICATION_KEYS]);
    expect(new Set(NOTIFICATION_KEYS).size).toBe(64);
  });

  it('opens a receipt on its invoice and other billing notices on Plan & billing', () => {
    expect(hrefFor('billing.receipt', { invoiceId: 'i1' })).toBe(
      '/settings/plan-and-billing/invoices/i1',
    );
    expect(hrefFor('billing.payment-failed', {})).toBe('/settings/plan-and-billing');
    expect(hrefFor('billing.subscription-ended', {})).toBe('/settings/plan-and-billing');
    const entry = getEntry('billing.payment-failed');
    expect(entry.group).toBe('billing');
    expect(entry.emailTemplate).toBe('candidate.payment-failed');
    expect(
      renderCopy(entry, entry.defaults.inApp ?? { title: '', body: '' }, { planName: 'Plus' }),
    ).toEqual({
      title: 'Your payment for Plus didn’t go through',
      body: 'Update your card to keep Plus.',
    });
  });

  it('opens a new resource on its page in the Resource library, email off by default', () => {
    expect(hrefFor('resource.added', { resourceId: 'r1' })).toBe('/resources/r1');
    expect(hrefFor('resource.added', {})).toBe('/resources');
    const entry = getEntry('resource.added');
    expect(entry.group).toBe('resources');
    expect(entry.emailTemplate).toBe('candidate.new-resource');
    const copy = renderCopy(entry, entry.defaults.inApp ?? { title: '', body: '' }, {
      examName: 'PLAB 1',
      resourceTitle: 'PLAB 1 High Yield Revision Checklist',
    });
    expect(copy).toEqual({
      title: 'New resource for PLAB 1',
      body: 'PLAB 1 High Yield Revision Checklist is in the Resource library.',
    });
  });

  it('opens group notifications on the group chat, the invitations or the group', () => {
    expect(hrefFor('group.message', { conversationId: 'c1' })).toBe('/messages/c1');
    expect(hrefFor('group.invited', { groupId: 'g1' })).toBe('/groups?tab=invitations');
    expect(hrefFor('group.suspended', { groupId: 'g1' })).toBe('/groups/g1');
  });

  it('opens a stopped calendar sync on Settings › Connected accounts', () => {
    expect(hrefFor('calendar.sync-stopped', { provider: 'google' })).toBe(
      '/settings/connected-accounts',
    );
    expect(getEntry('calendar.sync-stopped').isAlwaysOn).toBe(true);
  });

  it('opens partner requests on Find partners and announcements on Notifications', () => {
    expect(hrefFor('partner.request-received', { requestId: 'r1' })).toBe('/partners?tab=requests');
    expect(hrefFor('partner.request-accepted', { requestId: 'r1' })).toBe('/partners?tab=partners');
    expect(hrefFor('account.announcement', { announcementId: 'a1' })).toBe('/notifications');
  });

  it('keeps partner push words to the name only, for the lock screen', () => {
    for (const key of ['partner.request-received', 'partner.request-accepted'] as const) {
      const push = getEntry(key).defaults.push;
      const fields = [...`${push?.title ?? ''} ${push?.body ?? ''}`.matchAll(/\{\{(\w+)\}\}/g)];
      expect(fields.map((match) => match[1])).toEqual(['partnerName']);
      expect(getEntry(key).group).toBe('partners');
    }
  });

  it('renders announcements from their own words', () => {
    const entry = getEntry('account.announcement');
    const copy = renderCopy(entry, entry.defaults.inApp ?? { title: '', body: '' }, {
      announcementTitle: 'New: study groups',
      announcementBody: 'Create a group for your exam.',
    });
    expect(copy).toEqual({ title: 'New: study groups', body: 'Create a group for your exam.' });
    expect(entry.group).toBe('announcements');
    expect(entry.isAlwaysOn).toBe(false);
  });

  it('keeps every default within the channel limits and uses only known fields', () => {
    for (const entry of NOTIFICATION_CATALOGUE) {
      for (const channel of ['push', 'inApp'] as const) {
        const copy = entry.defaults[channel];
        if (!copy) continue;
        expect({ key: entry.key, channel, problem: checkTemplate(channel, copy) }).toEqual({
          key: entry.key,
          channel,
          problem: null,
        });
      }
    }
  });

  it('never uses a long dash in copy', () => {
    const text = JSON.stringify(NOTIFICATION_CATALOGUE);
    expect(text).not.toContain('—');
  });

  it('marks moderation notices as always on and in-app', () => {
    for (const key of [
      'moderation.notice',
      'moderation.report-reviewed',
      'moderation.appeal-answered',
    ] as const) {
      const entry = getEntry(key);
      expect(entry.isAlwaysOn).toBe(true);
      expect(entry.channels).toContain('inApp');
    }
  });

  it('renders fields and falls back when the body comes out empty', () => {
    const entry = getEntry('message.received');
    const copy = { title: '{{partnerName}} sent you a message', body: '{{messagePreview}}' };
    expect(
      renderCopy(entry, copy, { partnerName: 'Daniel Ubani', messagePreview: 'Hello' }),
    ).toEqual({
      title: 'Daniel Ubani sent you a message',
      body: 'Hello',
    });
    expect(renderCopy(entry, copy, { partnerName: 'Daniel Ubani' }).body).toBe(entry.fallbackBody);
  });

  it('turns missing values into empty text without leaving double spaces', () => {
    expect(
      renderText('Study {{sessionTitle}} with {{partnerName}}', { partnerName: 'Ada Obi' }),
    ).toBe('Study with Ada Obi');
  });

  it('accepts placeholders written as labels in single braces', () => {
    expect(normalisePlaceholders('Hi {first name}, {partner name} wrote')).toBe(
      'Hi {{firstName}}, {{partnerName}} wrote',
    );
    expect(normalisePlaceholders('Keep {{count}}')).toBe('Keep {{count}}');
  });

  it('reports unknown fields and lengths over the limit', () => {
    expect(checkTemplate('push', { title: 'Hi {{seatNumber}}', body: 'x' })).toEqual({
      field: 'title',
      problem: 'unknown_field',
      name: 'seatNumber',
    });
    expect(checkTemplate('push', { title: 'ok', body: 'Room {seat number}' })).toMatchObject({
      field: 'body',
      problem: 'unknown_field',
    });
    expect(checkTemplate('push', { title: 'x'.repeat(51), body: 'ok' })).toEqual({
      field: 'title',
      problem: 'too_long',
      max: TEMPLATE_LIMITS.push.title,
    });
    expect(checkTemplate('inApp', { title: 'x'.repeat(60), body: 'y'.repeat(141) })).toEqual({
      field: 'body',
      problem: 'too_long',
      max: 140,
    });
  });

  it('cuts message previews to 80 characters on one line', () => {
    const preview = messagePreview(`first line\n${'a'.repeat(100)}`);
    expect(preview.length).toBe(80);
    expect(preview).not.toContain('\n');
    expect(preview.endsWith('…')).toBe(true);
    expect(messagePreview('  short  ')).toBe('short');
  });

  it('links each kind to its webapp page', () => {
    expect(hrefFor('message.received', { conversationId: 'c1' })).toBe('/messages/c1');
    expect(hrefFor('session.requested', {})).toBe('/sessions?tab=requests');
    expect(hrefFor('session.moved', {})).toBe('/sessions');
    expect(hrefFor('moderation.notice', {})).toBe('/settings/account-standing');
  });

  it('logs notification emails under the notification key and others under the email key', () => {
    expect(deliveryKeyForEmail('candidate.session-booked')).toBe('session.accepted');
    expect(deliveryKeyForEmail('candidate.verify-email')).toBe('candidate.verify-email');
  });
});
