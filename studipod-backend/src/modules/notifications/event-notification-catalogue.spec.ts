import {
  EVENT_NOTIFICATIONS,
  GROUPED_NOTICE_KEYS,
  eventHrefFor,
} from './event-notification-catalogue';
import { checkTemplate, findEntry, hrefFor, renderCopy } from './notification-catalogue';
import { TEMPLATE_LIMITS } from './notifications.constants';

const fieldsIn = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]);

describe('event notification catalogue', () => {
  it('is part of the main catalogue, each key once', () => {
    const keys = EVENT_NOTIFICATIONS.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(findEntry(key)).toBeDefined();
    for (const key of GROUPED_NOTICE_KEYS) expect(keys).toContain(key);
  });

  it('puts each notice in the right settings group with the right channels', () => {
    const shape = Object.fromEntries(
      EVENT_NOTIFICATIONS.map((e) => [e.key, `${e.group}:${[...e.channels].sort().join(',')}`]),
    );
    expect(shape).toEqual({
      'group.removed': 'groups:email,inApp,push',
      'group.made-moderator': 'groups:inApp,push',
      'group.no-longer-moderator': 'groups:inApp,push',
      'group.made-owner': 'groups:email,inApp,push',
      'group.deleted': 'groups:email,inApp,push',
      'group.member-joined': 'groups:inApp,push',
      'group.mention': 'messages:inApp,push',
      'session.partner-waiting': 'sessions:inApp,push',
      'partner.request-expiring': 'partners:email,inApp,push',
      'message.reaction': 'messages:inApp,push',
    });
    for (const entry of EVENT_NOTIFICATIONS) {
      expect(entry.isAlwaysOn).toBe(false);
      expect(entry.emailTemplate !== null).toBe(entry.channels.includes('email'));
    }
  });

  it('keeps defaults within the limits, without long dashes', () => {
    for (const entry of EVENT_NOTIFICATIONS) {
      for (const channel of ['push', 'inApp'] as const) {
        const copy = entry.defaults[channel];
        expect(copy).toBeDefined();
        if (!copy) continue;
        expect(checkTemplate(channel, copy)).toBeNull();
        expect(copy.title.length).toBeLessThanOrEqual(TEMPLATE_LIMITS[channel].title);
      }
      expect(JSON.stringify(entry)).not.toContain('—');
    }
  });

  it('never names who removed, demoted, promoted or deleted, so blocks never matter there', () => {
    for (const key of [
      'group.removed',
      'group.made-moderator',
      'group.no-longer-moderator',
      'group.made-owner',
      'group.deleted',
    ]) {
      const entry = findEntry(key);
      const words = `${entry?.defaults.push?.title ?? ''} ${entry?.defaults.push?.body ?? ''}`;
      expect(fieldsIn(words).filter((field) => field !== 'groupName')).toEqual([]);
    }
  });

  it('keeps push words lock-screen safe: names, group and session titles, no request notes', () => {
    const allowed = new Set([
      'partnerName',
      'groupName',
      'sessionTitle',
      'messagePreview',
      'reaction',
    ]);
    for (const entry of EVENT_NOTIFICATIONS) {
      const push = entry.defaults.push;
      for (const field of fieldsIn(`${push?.title ?? ''} ${push?.body ?? ''}`)) {
        expect({ key: entry.key, field, ok: allowed.has(field ?? '') }).toEqual({
          key: entry.key,
          field,
          ok: true,
        });
      }
    }
    // The expiry reminder names only the sender.
    const expiring = findEntry('partner.request-expiring')?.defaults.push;
    expect(fieldsIn(`${expiring?.title} ${expiring?.body}`)).toEqual(['partnerName']);
  });

  it('renders "Sarah Okafor’s request expires tomorrow"', () => {
    const entry = findEntry('partner.request-expiring');
    if (!entry?.defaults.inApp) throw new Error('missing');
    expect(renderCopy(entry, entry.defaults.inApp, { partnerName: 'Sarah Okafor' }).body).toBe(
      'Sarah Okafor’s request expires tomorrow. Accept or decline it in Find partners.',
    );
  });

  it('opens the right page', () => {
    expect(hrefFor('group.removed', { groupId: 'g1' })).toBe('/groups');
    expect(hrefFor('group.deleted', { groupId: 'g1' })).toBe('/groups');
    expect(hrefFor('group.made-owner', { groupId: 'g1' })).toBe('/groups/g1');
    expect(hrefFor('group.member-joined', { groupId: 'g1' })).toBe('/groups/g1');
    expect(hrefFor('group.mention', { conversationId: 'c1', groupId: 'g1' })).toBe('/messages/c1');
    expect(hrefFor('message.reaction', { conversationId: 'c1' })).toBe('/messages/c1');
    expect(hrefFor('session.partner-waiting', { sessionId: 's1' })).toBe('/sessions/s1');
    expect(hrefFor('partner.request-expiring', { requestId: 'r1' })).toBe('/partners?tab=requests');
    expect(eventHrefFor('session.reminder', { sessionId: 's1' })).toBeNull();
  });
});
