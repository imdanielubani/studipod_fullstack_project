import { describe, expect, it } from 'vitest';

import {
  EMPTY_DRAFT,
  audienceLine,
  channelsLine,
  counterLine,
  countsLine,
  draftProblems,
  draftToInput,
  hasProblems,
  isWaiting,
  sentByName,
  waitLine,
} from './announcements';
import { ANNOUNCEMENT_BADGES, groupLabel } from './format';

describe('announcement composer helpers', () => {
  it('counts characters against the push limits and says how far over it is', () => {
    expect(counterLine('New: study groups', 50)).toBe('17 of 50 characters');
    expect(counterLine('  padded  ', 50)).toBe('6 of 50 characters');
    expect(counterLine('x'.repeat(51), 50)).toBe('1 character over the limit of 50.');
    expect(counterLine('x'.repeat(125), 120)).toBe('5 characters over the limit of 120.');
  });

  it('needs a title and a message within 50 and 120 characters', () => {
    expect(draftProblems(EMPTY_DRAFT)).toEqual({ title: 'Add a title.', body: 'Add a message.' });
    const ok = { ...EMPTY_DRAFT, title: 'x'.repeat(50), body: 'y'.repeat(120) };
    expect(hasProblems(draftProblems(ok))).toBe(false);
    expect(draftProblems({ ...ok, title: 'x'.repeat(51), body: 'y'.repeat(121) })).toEqual({
      title: 'Keep it to 50 characters.',
      body: 'Keep it to 120 characters.',
    });
  });

  it('trims the words and leaves push out when push is not set up', () => {
    const draft = { title: ' Hi ', body: ' News ', push: true, email: true };
    expect(draftToInput(draft, true)).toEqual({
      title: 'Hi',
      body: 'News',
      push: true,
      email: true,
    });
    expect(draftToInput(draft, false).push).toBe(false);
  });

  it('describes the audience, the channels and the counts', () => {
    expect(audienceLine(1234)).toContain('Goes to 1,234 candidates.');
    expect(audienceLine(1)).toContain('Goes to 1 candidate.');
    expect(channelsLine({ push: false, email: false })).toBe('In-app only');
    expect(channelsLine({ push: true, email: false })).toBe('In-app and push');
    expect(channelsLine({ push: true, email: true })).toBe('In-app, push and email');
    expect(countsLine({ delivered: 1200, skipped: 3, failed: 0 })).toBe(
      '1,200 delivered, 3 skipped, 0 failed',
    );
    expect(sentByName({ createdBy: null })).toBe('A former administrator');
    expect(sentByName({ createdBy: { id: 'adm_1', name: 'Daniel Ubani' } })).toBe('Daniel Ubani');
  });

  it('waits until the next allowed time', () => {
    const now = Date.parse('2026-12-16T10:00:00.000Z');
    expect(isWaiting(null, now)).toBe(false);
    expect(isWaiting('2026-12-16T10:05:00.000Z', now)).toBe(true);
    expect(isWaiting('2026-12-16T09:59:00.000Z', now)).toBe(false);
    expect(waitLine('2026-12-16T10:05:00.000Z')).toMatch(/every 10 minutes\. .* at \d\d:\d\d\.$/);
  });

  it('keeps every line free of the long dash', () => {
    const lines = [
      audienceLine(5),
      waitLine('2026-12-16T10:05:00.000Z'),
      counterLine('x'.repeat(60), 50),
      ...Object.values(ANNOUNCEMENT_BADGES).map((badge) => badge.label),
    ];
    expect(lines.some((line) => line.includes('\u2014'))).toBe(false);
  });
});

describe('group labels', () => {
  it('labels the new groups and shows unknown groups as written', () => {
    expect(groupLabel('partners')).toBe('Partners');
    expect(groupLabel('announcements')).toBe('Announcements');
    expect(groupLabel('billing')).toBe('Billing');
  });
});
