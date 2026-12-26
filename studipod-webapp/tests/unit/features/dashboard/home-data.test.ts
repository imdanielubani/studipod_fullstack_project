import { describe, expect, it } from 'vitest';

import { HOME_ERROR_CODES } from '@/features/dashboard/api';
import { createUnavailableHomeApi } from '@/features/dashboard/api';
import { homeSummarySchema } from '@/features/dashboard/api/http-home-api';
import { createMockHomeApi } from '../../../support/mocks/dashboard/mock-home-api';
import { formatExamMonth } from '@/features/dashboard/lib/format';
import {
  examLineOf,
  groupFromSummary,
  partnerFromCard,
  practiceAmount,
  withJoined,
  type HomeGroup,
} from '@/features/dashboard/lib/home-view';
import type { GroupSummary } from '@/features/groups/api';
import type { CandidateCard } from '@/features/matching/api';

const SUMMARY = {
  week: {
    startsAt: '2026-12-07T00:00:00.000Z',
    endsAt: '2026-12-14T00:00:00.000Z',
    timeZone: 'Europe/London',
  },
  sessionsThisWeek: 3,
  practiceMinutesThisWeek: 90,
  profile: { completion: 80, missing: ['subjects', 'photo'] },
};

describe('Home API', () => {
  it('reads GET /home', () => {
    expect(homeSummarySchema.parse(SUMMARY)).toEqual(SUMMARY);
  });

  it('drops profile items it does not know rather than failing Home', () => {
    const parsed = homeSummarySchema.parse({
      ...SUMMARY,
      profile: { completion: 80, missing: ['subjects', 'video-intro', 'photo'] },
    });
    expect(parsed.profile.missing).toEqual(['subjects', 'photo']);
  });

  it('refuses figures that make no sense', () => {
    expect(() => homeSummarySchema.parse({ ...SUMMARY, sessionsThisWeek: -1 })).toThrow();
    expect(() =>
      homeSummarySchema.parse({ ...SUMMARY, profile: { completion: 120, missing: [] } }),
    ).toThrow();
  });

  it('answers in mock mode with a believable week', async () => {
    const api = createMockHomeApi({ latencyMs: 0, now: () => new Date(2026, 11, 10, 15, 0) });
    const summary = await api.summary();
    expect(summary).toMatchObject({
      sessionsThisWeek: 3,
      practiceMinutesThisWeek: 90,
      profile: { completion: 90, missing: ['photo'] },
    });
    expect(new Date(summary.week.startsAt).getDay()).toBe(1);
    expect(Date.parse(summary.week.endsAt) - Date.parse(summary.week.startsAt)).toBe(
      7 * 86_400_000,
    );
  });

  it('says Home is unavailable in a build without an API', async () => {
    await expect(createUnavailableHomeApi().summary()).rejects.toMatchObject({
      status: 503,
      code: HOME_ERROR_CODES.unavailable,
    });
  });
});

const CARD: CandidateCard = {
  id: 'u-ifeoma',
  name: 'Ifeoma Nwosu',
  firstName: 'Ifeoma',
  initials: 'IN',
  photoUrl: null,
  profession: '',
  city: 'Birmingham',
  countryCode: 'GB',
  countryLabel: 'United Kingdom',
  gmtOffset: 0,
  localTime: '16:45',
  match: 93,
  rating: 'excellent',
  isOnline: false,
  lastSeenAt: null,
  presenceVisible: true,
  sessions: 4,
  joinedAt: '2026-10-01T00:00:00.000Z',
  examId: 'gb-final-frca',
  examName: 'Final FRCA',
  matchKind: 'exact',
  theirExamId: 'gb-final-frca',
  theirExamName: 'Final FRCA',
  categoryName: null,
  sharedExams: [],
  sharedCount: 1,
  reasons: [
    { kind: 'check', text: 'Same exam: Final FRCA' },
    { kind: 'time', text: 'Free Tue & Thu evenings' },
  ],
  relation: 'requested',
};

describe('Home view', () => {
  it('shows a Discover card with its real reasons and request', () => {
    expect(partnerFromCard(CARD, 'Final FRCA')).toMatchObject({
      id: 'u-ifeoma',
      name: 'Ifeoma Nwosu',
      profession: '',
      examName: 'Final FRCA',
      match: 93,
      reasons: ['Same exam: Final FRCA', 'Free Tue & Thu evenings'],
      isRequested: true,
    });
    expect(partnerFromCard({ ...CARD, relation: 'none' }, 'Final FRCA').isRequested).toBe(false);
  });

  it('keeps how a Discover card matched: the same exam, or a related one with its category', () => {
    expect(partnerFromCard(CARD, 'Final FRCA')).toMatchObject({
      matchKind: 'exact',
      theirExamName: 'Final FRCA',
    });
    const related = partnerFromCard(
      {
        ...CARD,
        matchKind: 'category',
        theirExamId: 'gb-primary-frca',
        theirExamName: 'Primary FRCA',
        categoryName: 'Anaesthetics',
      },
      'Final FRCA',
    );
    expect(related).toMatchObject({
      examId: 'gb-final-frca',
      examName: 'Final FRCA',
      matchKind: 'category',
      theirExamName: 'Primary FRCA',
      categoryName: 'Anaesthetics',
    });
  });

  it('takes a group’s size and room from Groups', () => {
    const summary = {
      id: 'g-1',
      name: 'Pharmacology nightly',
      initials: 'PN',
      memberCount: 50,
      isFull: true,
    } as GroupSummary;
    expect(groupFromSummary(summary)).toEqual({
      id: 'g-1',
      name: 'Pharmacology nightly',
      initials: 'PN',
      members: 50,
      isFull: true,
      isMember: false,
    });
    expect(groupFromSummary({ ...summary, myRole: 'member' }).isMember).toBe(true);
  });

  it('keeps groups joined here where they were when the list loads again', () => {
    const group = (id: string): HomeGroup => ({
      id,
      name: id,
      initials: id,
      members: 3,
      isFull: false,
      isMember: false,
    });
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(group) as [HomeGroup, ...HomeGroup[]];
    // b (second) and d (fourth) were joined; Discover now answers a, c and e.
    const shown = withJoined(
      [a, c!, group('e')],
      [
        { group: d!, index: 3 },
        { group: b!, index: 1 },
      ],
    );
    expect(shown.map((entry) => entry.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    // Still listed (the answer came before the refresh): shown once.
    expect(withJoined([a, b!], [{ group: b!, index: 1 }]).map((entry) => entry.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('counts down to the next exam day, else names the month, else the exam', () => {
    const now = new Date(2026, 10, 26, 16, 45);
    const exam = { name: 'Final FRCA', examMonth: '2027-09', examDays: ['2027-09-15'] };
    expect(examLineOf(exam, now)).toEqual({
      kind: 'day',
      name: 'Final FRCA',
      date: '2027-09-15',
      days: 293,
    });
    expect(examLineOf({ ...exam, examDays: [] }, now)).toEqual({
      kind: 'month',
      name: 'Final FRCA',
      month: '2027-09',
    });
    expect(examLineOf({ ...exam, examDays: [], examMonth: null }, now)).toEqual({
      kind: 'none',
      name: 'Final FRCA',
    });
    expect(formatExamMonth('2027-09')).toBe('Sep 2027');
  });

  it('shows practice in minutes under an hour, else hours to one decimal', () => {
    expect(practiceAmount(0)).toEqual({ unit: 'hours', hours: 0 });
    expect(practiceAmount(45)).toEqual({ unit: 'minutes', minutes: 45 });
    expect(practiceAmount(60)).toEqual({ unit: 'hours', hours: 1 });
    expect(practiceAmount(100)).toEqual({ unit: 'hours', hours: 1.7 });
  });
});
