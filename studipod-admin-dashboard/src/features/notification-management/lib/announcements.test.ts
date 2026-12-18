import { describe, expect, it } from 'vitest';

import {
  DELIVERY_NOTE,
  EMPTY_DRAFT,
  audienceSentence,
  audienceWords,
  channelsLine,
  counterLine,
  countsLine,
  draftProblems,
  draftScheduledAt,
  draftToInput,
  hasProblems,
  isWaiting,
  nameAudience,
  people,
  scheduleProblem,
  scheduleWhen,
  scheduleWhenInline,
  sentByName,
  suggestedSchedule,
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
    const draft = { ...EMPTY_DRAFT, title: ' Hi ', body: ' News ', push: true, email: true };
    expect(draftToInput(draft, true)).toEqual({
      title: 'Hi',
      body: 'News',
      push: true,
      email: true,
      audience: { countries: [], exams: [], verifiedOnly: false },
      scheduledAt: null,
    });
    expect(draftToInput(draft, false).push).toBe(false);
  });

  it('sends the chosen audience, or everyone when that is picked', () => {
    const some = {
      ...EMPTY_DRAFT,
      title: 'Hi',
      body: 'News',
      audienceMode: 'some' as const,
      countries: ['GB'],
      exams: ['exm_final_frca'],
      verifiedOnly: true,
    };
    expect(draftToInput(some, true).audience).toEqual({
      countries: ['GB'],
      exams: ['exm_final_frca'],
      verifiedOnly: true,
    });
    // Chosen countries are kept but not sent while "every candidate" is picked.
    expect(draftToInput({ ...some, audienceMode: 'everyone' }, true).audience).toEqual({
      countries: [],
      exams: [],
      verifiedOnly: true,
    });
    expect(draftProblems({ ...some, countries: [], exams: [] }).audience).toBe(
      'Choose at least one country or exam, or send it to every candidate.',
    );
  });

  it('reads the date and time in this time zone and sends it in UTC', () => {
    const draft = { ...EMPTY_DRAFT, sendMode: 'later' as const, date: '2026-12-18', time: '09:30' };
    const at = draftScheduledAt(draft);
    expect(at).toEqual(new Date(2026, 11, 18, 9, 30));
    expect(draftToInput(draft, true).scheduledAt).toBe(at?.toISOString());
    expect(draftScheduledAt({ date: '2026-12-18', time: '' })).toBeNull();
  });

  it('schedules between 10 minutes and 30 days ahead', () => {
    const now = new Date(2026, 11, 16, 10, 0).getTime();
    expect(scheduleProblem({ date: '', time: '' }, now)).toBe('Choose a date and a time.');
    expect(scheduleProblem({ date: '2026-12-16', time: '10:05' }, now)).toBe(
      'Choose a time at least 10 minutes from now.',
    );
    expect(scheduleProblem({ date: '2026-12-16', time: '10:10' }, now)).toBeUndefined();
    expect(scheduleProblem({ date: '2027-01-20', time: '10:00' }, now)).toBe(
      'Choose a time within the next 30 days.',
    );
    expect(suggestedSchedule(now)).toEqual({ date: '2026-12-16', time: '12:00' });
    const draft = { ...EMPTY_DRAFT, title: 'Hi', body: 'News', sendMode: 'later' as const };
    expect(draftProblems(draft, now).schedule).toBe('Choose a date and a time.');
    // Sending now never checks the time.
    expect(draftProblems({ ...draft, sendMode: 'now' }, now).schedule).toBeUndefined();
  });

  it('says the audience in words', () => {
    const options = {
      countries: [
        { value: 'GB', label: 'United Kingdom' },
        { value: 'NG', label: 'Nigeria' },
        { value: 'IE', label: 'Ireland' },
      ],
      exams: [
        { value: 'frca', label: 'Final FRCA' },
        { value: 'mrcp', label: 'MRCP Part 1' },
      ],
    };
    const words = (countries: string[], exams: string[], verifiedOnly = false) =>
      audienceWords(nameAudience({ countries, exams, verifiedOnly }, options));
    expect(
      audienceSentence(
        nameAudience({ countries: ['GB'], exams: ['frca'], verifiedOnly: false }, options),
        312,
      ),
    ).toBe('Candidates preparing for Final FRCA in the United Kingdom: 312 people');
    expect(words([], [])).toBe('Every active candidate');
    expect(words([], [], true)).toBe('Every active candidate with a verified email');
    expect(words(['NG'], [], true)).toBe('Candidates in Nigeria with a verified email');
    expect(words(['GB', 'NG', 'IE'], [])).toBe(
      'Candidates in the United Kingdom, Nigeria or Ireland',
    );
    expect(words([], ['frca', 'mrcp'])).toBe('Candidates preparing for Final FRCA or MRCP Part 1');
    expect(words(['XX'], [])).toBe('Candidates in XX');
    expect(people(1)).toBe('1 person');
    expect(people(1234)).toBe('1,234 people');
  });

  it('says when a scheduled one goes', () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 30);
    expect(scheduleWhen(today.toISOString())).toBe('Today at 11:30 PM');
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0);
    expect(scheduleWhen(tomorrow.toISOString())).toBe('Tomorrow at 9:00 AM');
    expect(scheduleWhenInline(tomorrow.toISOString())).toBe('tomorrow at 9:00 AM');
    const later = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3, 9, 0);
    expect(scheduleWhen(later.toISOString())).toMatch(
      /^[A-Z][a-z]+day \d{1,2} [A-Z][a-z]+( \d{4})? at 9:00 AM$/,
    );
    expect(scheduleWhenInline(later.toISOString())).toMatch(/^on [A-Z][a-z]+day /);
  });

  it('describes the audience, the channels and the counts', () => {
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
    expect(waitLine('2026-12-16T10:05:00.000Z')).toMatch(
      /every 10 minutes\. .* at \d{1,2}:\d\d [AP]M, or schedule it for later\.$/,
    );
  });

  it('keeps every line free of the long dash', () => {
    const lines = [
      DELIVERY_NOTE,
      audienceWords({ countries: [], exams: [], verifiedOnly: true }),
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
    expect(groupLabel('feed')).toBe('Feed activity');
    expect(groupLabel('billing')).toBe('Billing');
  });
});
