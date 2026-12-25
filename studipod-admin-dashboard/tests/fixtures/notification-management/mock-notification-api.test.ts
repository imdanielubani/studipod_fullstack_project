import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import type { NotificationApi } from '@/features/notification-management/api/contract';
import { createMockNotificationApi } from '@tests/fixtures/notification-management/mock-notification-api';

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
    // More than one page of each: account emails, reminders and updates included.
    expect(email.total).toBeGreaterThan(8);
    expect(push.total).toBeGreaterThan(8);
    expect(push.items.every((row) => row.channel === 'push')).toBe(true);
    expect(inApp.items.some((row) => row.isAlwaysOn)).toBe(true);
    const second = await api.listTemplates({ channel: 'email', search: '', page: 2 });
    expect(second.items[0]?.key).not.toBe(email.items[0]?.key);
  });

  it('searches by name', async () => {
    const page = await api.listTemplates({ channel: 'push', search: 'session moved', page: 1 });
    expect(page.items.map((row) => row.name)).toEqual(['Session moved']);
  });

  it('lists “Rate your session” for push and in-app only', async () => {
    const push = await api.listTemplates({ channel: 'push', search: 'rate your', page: 1 });
    expect(push.items.map((row) => row.key)).toEqual(['session.feedback']);
    const email = await api.listTemplates({ channel: 'email', search: 'rate your', page: 1 });
    expect(email.items).toHaveLength(0);
    const detail = await api.getTemplate('inApp', 'session.feedback');
    expect(detail).toMatchObject({
      group: 'sessions',
      title: 'Rate your session',
      body: 'How was your session with {{partnerName}}?',
    });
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
  // Sample messages are dated minutes before now; pin midday so "today" never crosses midnight.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 18, 13, 0) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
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
      rateSession: false,
    } as const;

    const noReason = await errorOf(api.saveReminderRule('session', settings, undefined));
    expect(noReason.code).toBe('common.validation_failed');
    const saved = await api.saveReminderRule('session', settings, 'Later second reminder');
    expect(saved.session).toMatchObject({
      secondBefore: '30m',
      rateSession: false,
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

describe('createMockNotificationApi push setup and new messages', () => {
  it('says whether push is set up on every template page', async () => {
    expect((await api.listTemplates({ channel: 'push', search: '', page: 1 })).pushAvailable).toBe(
      true,
    );
    const noPush = createMockNotificationApi({ latencyMs: 0, pushAvailable: false });
    expect(
      (await noPush.listTemplates({ channel: 'email', search: '', page: 1 })).pushAvailable,
    ).toBe(false);
  });

  it('lists the partner and announcement messages with their groups and email templates', async () => {
    const push = await api.listTemplates({ channel: 'push', search: 'partner', page: 1 });
    expect(push.items.map((row) => [row.name, row.group])).toEqual(
      expect.arrayContaining([
        ['Partner request', 'partners'],
        ['Partner request accepted', 'partners'],
        ['Partner request expiring', 'partners'],
        ['Partner waiting in the room', 'sessions'],
      ]),
    );
    expect(push.items).toHaveLength(4);
    const email = await api.listTemplates({ channel: 'email', search: 'announcement', page: 1 });
    expect(email.items[0]).toMatchObject({ key: 'candidate.announcement', group: 'announcements' });
    const detail = await api.getTemplate('inApp', 'account.announcement');
    expect(detail.fields.map((field) => field.key)).toContain('announcementBody');
  });
});

describe('createMockNotificationApi feed activity', () => {
  it('lists likes, comments, replies and comment likes in the Feed activity group, push and in-app only', async () => {
    for (const channel of ['push', 'inApp'] as const) {
      const keys = [];
      for (const search of [
        'Like on your post',
        'Comment on your post',
        'Reply to your comment',
        'Like on your comment',
      ]) {
        const page = await api.listTemplates({ channel, search, page: 1 });
        keys.push(...page.items.map((row) => [row.key, row.group]));
      }
      expect(keys).toEqual([
        ['feed.like', 'feed'],
        ['feed.comment', 'feed'],
        ['feed.reply', 'feed'],
        ['feed.comment-like', 'feed'],
      ]);
    }
    const email = await api.listTemplates({ channel: 'email', search: 'your post', page: 1 });
    expect(email.items).toHaveLength(0);
    const commentLikes = await api.listTemplates({
      channel: 'email',
      search: 'your comment',
      page: 1,
    });
    expect(commentLikes.items).toHaveLength(0);
    const liked = await api.getTemplate('push', 'feed.comment-like');
    expect(liked.fields.map((field) => field.key)).toContain('commentPreview');
    const detail = await api.getTemplate('inApp', 'feed.like');
    expect(detail.fields.map((field) => field.key)).toEqual(
      expect.arrayContaining(['partnerName', 'feedItem', 'postPreview']),
    );
  });
});

describe('createMockNotificationApi announcements', () => {
  const input = {
    title: 'New: mock exams',
    body: 'Try a timed mock exam.',
    push: true,
    email: true,
    audience: { countries: [], exams: [], verifiedOnly: false },
    scheduledAt: null,
  };
  const HOUR = 3_600_000;
  const later = (ms: number) => new Date(Date.now() + ms).toISOString();

  it('lists scheduled, cancelled and sent announcements with no wait', async () => {
    const page = await api.listAnnouncements(1);
    expect(page.items.map((item) => item.status)).toEqual([
      'scheduled',
      'cancelled',
      'sent',
      'sent',
      'sent',
    ]);
    expect(page).toMatchObject({ audience: 1284, pushAvailable: true, nextAllowedAt: null });
    expect(page.items[0]?.audience.exams[0]?.label).toBe('Final FRCA');
    expect(page.items[2]?.createdBy?.name).toBe('Daniel Ubani');
  });

  it('counts an audience and refuses choices outside the catalogue', async () => {
    const options = await api.getAudienceOptions();
    expect(options.countries.some((country) => country.label === 'United Kingdom')).toBe(true);
    const everyone = await api.countAudience({ countries: [], exams: [], verifiedOnly: false });
    expect(everyone).toBe(1284);
    const some = await api.countAudience({
      countries: ['GB'],
      exams: ['exm_final_frca'],
      verifiedOnly: false,
    });
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(everyone);
    const unknown = await errorOf(
      api.countAudience({ countries: ['XX'], exams: [], verifiedOnly: false }),
    );
    expect(unknown).toMatchObject({ status: 400, code: 'notifications.unknown_audience' });
  });

  it('schedules one with the code, keeps 10 minutes between times, and cancels it', async () => {
    const soon = await errorOf(api.startAnnouncement({ ...input, scheduledAt: later(5 * 60_000) }));
    expect(soon).toMatchObject({ status: 400, code: 'notifications.schedule_out_of_range' });

    const at = later(5 * HOUR);
    const challenge = await api.startAnnouncement({ ...input, scheduledAt: at });
    const scheduled = await api.confirmAnnouncement(challenge.challengeId, '123456');
    expect(scheduled).toMatchObject({ status: 'scheduled', scheduledAt: at, startedAt: null });
    // A scheduled one hours away doesn't stop sending now.
    expect((await api.listAnnouncements(1)).nextAllowedAt).toBeNull();

    const clash = await errorOf(
      api.startAnnouncement({ ...input, scheduledAt: later(5 * HOUR + 3 * 60_000) }),
    );
    expect(clash).toMatchObject({ status: 409, code: 'notifications.announcement_time_taken' });

    const cancelled = await api.cancelAnnouncement(scheduled.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', cancelledBy: { name: 'Daniel Ubani' } });
    const again = await errorOf(api.cancelAnnouncement(scheduled.id));
    expect(again).toMatchObject({
      status: 409,
      code: 'notifications.announcement_not_cancellable',
    });
  });

  it('asks for a code, rejects 000000, then queues the announcement and starts the 10-minute wait', async () => {
    const challenge = await api.startAnnouncement(input);
    expect(challenge.maskedEmail).toBe('d••••@studipod.com');

    const wrong = await errorOf(api.confirmAnnouncement(challenge.challengeId, '000000'));
    expect(wrong).toMatchObject({ status: 400, code: 'CODE_INCORRECT' });
    expect(wrong.meta).toMatchObject({ attemptsRemaining: 4 });

    const sent = await api.confirmAnnouncement(challenge.challengeId, '482913');
    expect(sent).toMatchObject({ title: input.title, status: 'queued', push: true, email: true });

    const page = await api.listAnnouncements(1);
    expect(page.items[0]?.id).toBe(sent.id);
    expect(page.nextAllowedAt).not.toBeNull();

    const again = await errorOf(api.startAnnouncement(input));
    expect(again).toMatchObject({ status: 409, code: 'notifications.announcement_too_soon' });
    expect(again.meta).toHaveProperty('availableAt');

    const used = await errorOf(api.confirmAnnouncement(challenge.challengeId, '482913'));
    expect(used).toMatchObject({ status: 410, code: 'CHALLENGE_EXPIRED' });
  });

  it('checks the words and the resend wait', async () => {
    const empty = await errorOf(api.startAnnouncement({ ...input, title: '  ' }));
    expect(empty.fieldErrors).toEqual([{ field: 'title', issue: 'required' }]);
    const long = await errorOf(api.startAnnouncement({ ...input, body: 'x'.repeat(121) }));
    expect(long.fieldErrors[0]?.field).toBe('body');

    const challenge = await api.startAnnouncement(input);
    const early = await errorOf(api.resendAnnouncementCode(challenge.challengeId));
    expect(early).toMatchObject({ status: 429, code: 'RESEND_TOO_SOON' });
  });

  it('locks the account after five wrong codes', async () => {
    const challenge = await api.startAnnouncement(input);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await errorOf(api.confirmAnnouncement(challenge.challengeId, '000000'));
    }
    const locked = await errorOf(api.confirmAnnouncement(challenge.challengeId, '000000'));
    expect(locked).toMatchObject({ status: 423, code: 'ACCOUNT_LOCKED' });
  });

  it('never sends push when push is not set up', async () => {
    const noPush = createMockNotificationApi({ latencyMs: 0, pushAvailable: false });
    const challenge = await noPush.startAnnouncement(input);
    const sent = await noPush.confirmAnnouncement(challenge.challengeId, '123456');
    expect(sent.push).toBe(false);
    expect((await noPush.listAnnouncements(1)).pushAvailable).toBe(false);
  });
});

describe('createMockNotificationApi notices about things people do', () => {
  it('lists the study group messages under Study groups with their emails', async () => {
    const removed = await api.getTemplate('push', 'group.removed');
    expect(removed).toMatchObject({ group: 'groups', title: 'Removed from a study group' });
    expect(removed.fields.map((field) => field.key)).toContain('groupName');
    const reaction = await api.getTemplate('inApp', 'message.reaction');
    expect(reaction.fields.map((field) => field.key)).toContain('reaction');
    const email = await api.listTemplates({ channel: 'email', search: 'group', page: 1 });
    expect(email.items.map((row) => row.name)).toEqual(
      expect.arrayContaining(['Removed from a group', 'Made the group admin', 'Group deleted']),
    );
    const mention = await api.listTemplates({ channel: 'email', search: 'mentioned', page: 1 });
    expect(mention.items).toHaveLength(0);
  });
});
