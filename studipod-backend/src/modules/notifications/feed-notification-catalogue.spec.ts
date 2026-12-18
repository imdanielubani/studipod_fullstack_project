import { findTemplate } from '../email/content/template-registry';
import { FEED_NOTIFICATIONS } from './feed-notification-catalogue';
import { feedFields, feedOutcomeOf, formatPauseEnd, type FeedLookups } from './feed-notice-fields';
import { checkTemplate, getEntry, hrefFor, NOTIFICATION_KEYS } from './notification-catalogue';

describe('Feed notices in the catalogue', () => {
  it('lists every feed notice once, always on, in the account group', () => {
    const keys = FEED_NOTIFICATIONS.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(NOTIFICATION_KEYS).toContain(key);
      expect(getEntry(key)).toMatchObject({ group: 'account', isAlwaysOn: true });
    }
  });

  it('has valid in-app words, and an email template only where it emails', () => {
    for (const entry of FEED_NOTIFICATIONS) {
      const copy = entry.defaults.inApp;
      expect(copy).toBeDefined();
      if (copy) expect(checkTemplate('inApp', copy)).toBeNull();
      expect(entry.channels.includes('email')).toBe(entry.emailTemplate !== null);
      if (entry.emailTemplate) expect(findTemplate(entry.emailTemplate)).toBeDefined();
    }
  });

  it('emails removals and every change to posting, and nothing else', () => {
    const emailed = FEED_NOTIFICATIONS.filter((entry) => entry.emailTemplate !== null).map(
      (entry) => entry.key,
    );
    expect(emailed).toEqual([
      'feed.removed',
      'feed.collection-removed',
      'feed.posting-paused',
      'feed.pause-changed',
      'feed.posting-restored',
    ]);
  });

  it('opens the feed', () => {
    expect(hrefFor('feed.removed', { feedActivityId: 'a1' })).toBe('/feed');
    expect(hrefFor('feed.posting-paused', { feedPauseId: 'p1' })).toBe('/feed');
  });

  it('opens the candidate’s profile for notices about a collection', () => {
    for (const key of [
      'feed.collection-removed',
      'feed.collection-renamed',
      'feed.collection-restored',
    ]) {
      expect(hrefFor(key, { feedActivityId: 'a1' })).toBe('/profile');
    }
  });
});

describe('feedFields', () => {
  const lookups: FeedLookups = {
    activity: new Map([
      ['a1', { area: 'POSTS', action: 'Removed post', reason: 'Shares exam answers.' }],
      ['a2', { area: 'COMMENTS', action: 'Dismissed reports', reason: 'Not against the rules.' }],
      ['a3', { area: 'ACCESS', action: 'Changed pause end', reason: 'Reviewed again.' }],
      ['a4', { area: 'COLLECTIONS', action: 'Removed collection', reason: 'Names a patient.' }],
    ]),
    pauses: new Map([
      ['p1', { until: new Date('2026-12-22T09:00:00.000Z'), reason: 'Selling answers.' }],
    ]),
  };

  it('names the item, the reason and what reporters are told', () => {
    expect(feedFields('feed.removed', { feedActivityId: 'a1' }, lookups, null)).toEqual({
      feedItem: 'post',
      feedReason: 'Shares exam answers.',
      feedOutcome: 'We removed it from the feed.',
    });
    expect(
      feedFields('feed.report-reviewed', { feedActivityId: 'a2' }, lookups, null).feedOutcome,
    ).toBe('It doesn’t break the feed rules, so it stays up.');
  });

  it('words a collection’s removal for its owner and for the people who reported it', () => {
    expect(feedFields('feed.collection-removed', { feedActivityId: 'a4' }, lookups, null)).toEqual({
      feedItem: 'collection',
      feedReason: 'Names a patient.',
      feedOutcome: 'We removed it from their profile.',
    });
  });

  it('gives the pause end in the reader’s time zone, and the change’s own reason first', () => {
    const fields = feedFields(
      'feed.pause-changed',
      { feedActivityId: 'a3', feedPauseId: 'p1' },
      lookups,
      'Africa/Lagos',
    );
    expect(fields.pauseEnds).toBe('Tue 22 Dec 2026');
    expect(fields.feedReason).toBe('Reviewed again.');
    expect(feedFields('feed.posting-paused', { feedPauseId: 'p1' }, lookups, null).feedReason).toBe(
      'Selling answers.',
    );
  });

  it('adds nothing for other notices or unknown ids', () => {
    expect(feedFields('session.reminder', { feedActivityId: 'a1' }, lookups, null)).toEqual({});
    expect(feedFields('feed.removed', { feedActivityId: 'gone' }, lookups, null)).toEqual({});
    expect(feedFields('feed.removed', {}, undefined, null)).toEqual({});
  });

  it('says what happened from the action', () => {
    expect(feedOutcomeOf('Hid reel')).toBe('We hid it from the feed.');
    expect(feedOutcomeOf('Removed photo')).toBe('We removed it from the feed.');
    expect(feedOutcomeOf('Renamed collection')).toBe('We gave it a new name.');
    expect(feedOutcomeOf('Removed collection')).toBe('We removed it from their profile.');
  });

  it('falls back to UTC for an unknown time zone', () => {
    expect(formatPauseEnd(new Date('2026-12-22T23:30:00.000Z'), 'Nowhere/Else')).toBe(
      'Tue 22 Dec 2026',
    );
    expect(formatPauseEnd(new Date('2026-12-22T23:30:00.000Z'), 'Africa/Lagos')).toBe(
      'Wed 23 Dec 2026',
    );
  });
});
