import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import type { CandidateAnswers } from '../../modules/matching/matching-pool.service';
import {
  countryWanted,
  exactFirst,
  facetsOf,
  passesFilters,
  recommendedFirst,
  sortEntries,
  viewerOf,
  type DiscoverEntry,
  type DiscoverFilters,
} from './discover-filters';
import { DEFAULT_MATCHING_SETTINGS } from '../../modules/matching/matching.constants';
import { offsetOf, visibleOnline, type ViewContext } from './partner-views';

const NOW = new Date('2026-12-12T12:00:00Z');
const ANY: DiscoverFilters = {
  matchSchedule: false,
  timezone: 'any',
  nearTimezoneHours: 2,
  language: null,
  country: null,
  onlyMyCountry: false,
};
const LONDON = { homeCountry: 'GB', regionId: 'london', timezone: 'Europe/London' };
const PARIS = { homeCountry: 'FR', regionId: 'ile-de-france', timezone: 'Europe/Paris' };
const DAY = (date: string, slot: 'morning' | 'afternoon' | 'evening' = 'evening') => ({
  date,
  slot,
});

function answers(changes: Partial<CandidateAnswers> = {}): CandidateAnswers {
  return {
    location: LONDON,
    'study-style': { languages: ['en'] },
    'exam-days': { days: [DAY('2027-09-14')] },
    ...changes,
  };
}

let next = 0;
function entry(
  changes: Partial<CandidateAnswers> = {},
  extra: {
    percent?: number;
    online?: boolean;
    kind?: 'exact' | 'category';
    shared?: string[];
    primaryShared?: boolean;
    createdAt?: Date;
  } = {},
): DiscoverEntry {
  next += 1;
  return {
    member: {
      user: {
        id: `user-${String(next).padStart(3, '0')}`,
        firstName: 'Test',
        lastName: `Person ${next}`,
        photoKey: null,
        lastActiveAt: null,
        lastSeenAt: null,
        showOnlineStatus: true,
        createdAt: extra.createdAt ?? NOW,
      },
      answers: answers(changes),
    },
    result: {
      examId: 'gb-final-frca',
      theirExamId: extra.kind === 'category' ? 'gb-primary-frca' : 'gb-final-frca',
      kind: extra.kind ?? 'exact',
      percent: extra.percent ?? 80,
      factors: [],
      sharedExamIds: extra.kind === 'category' ? [] : (extra.shared ?? ['gb-final-frca']),
      primaryShared: extra.kind === 'category' ? false : (extra.primaryShared ?? true),
    },
    online: extra.online ?? false,
  };
}

const me = viewerOf(answers(), NOW);
const passes = (item: DiscoverEntry, filters: Partial<DiscoverFilters>, viewer = me) =>
  passesFilters(item, viewer, { ...ANY, ...filters }, NOW);

describe('offsetOf', () => {
  it('is null without a timezone instead of a made-up GMT+0', () => {
    expect(offsetOf(answers({ location: undefined }), NOW)).toBeNull();
    expect(offsetOf(answers({ location: { ...LONDON, timezone: '' } }), NOW)).toBeNull();
    expect(offsetOf(answers({ location: { ...LONDON, timezone: 'Nowhere/Else' } }), NOW)).toBe(
      null,
    );
    expect(offsetOf(answers({ location: PARIS }), NOW)).toBe(1);
  });
});

describe('timezone filter', () => {
  it('leaves out people without a timezone from same and near', () => {
    const noZone = entry({ location: { ...LONDON, timezone: '' } });
    expect(passes(noZone, { timezone: 'same' })).toBe(false);
    expect(passes(noZone, { timezone: 'near' })).toBe(false);
    expect(passes(noZone, { timezone: 'any' })).toBe(true);
  });

  it('compares offsets: same is equal, near is within the hours set', () => {
    const paris = entry({ location: PARIS });
    expect(passes(paris, { timezone: 'same' })).toBe(false);
    expect(passes(paris, { timezone: 'near' })).toBe(true);
    expect(passes(paris, { timezone: 'near', nearTimezoneHours: 0 })).toBe(false);
  });

  it('is ignored when the viewer has no timezone', () => {
    const viewer = viewerOf(answers({ location: undefined }), NOW);
    expect(viewer.offset).toBeNull();
    expect(passes(entry({ location: PARIS }), { timezone: 'same' }, viewer)).toBe(true);
  });
});

describe('Match my schedule', () => {
  it('needs at least one exam day and part of the day in common', () => {
    const sameDay = entry({ 'exam-days': { days: [DAY('2027-09-20'), DAY('2027-09-14')] } });
    const otherSlot = entry({ 'exam-days': { days: [DAY('2027-09-14', 'morning')] } });
    const none = entry({ 'exam-days': { days: [] } });
    expect(passes(sameDay, { matchSchedule: true })).toBe(true);
    expect(passes(otherSlot, { matchSchedule: true })).toBe(false);
    expect(passes(none, { matchSchedule: true })).toBe(false);
    expect(passes(none, { matchSchedule: false })).toBe(true);
  });

  it('is ignored when the viewer picked no exam days', () => {
    const viewer = viewerOf(answers({ 'exam-days': undefined }), NOW);
    expect(viewer.slots.size).toBe(0);
    expect(passes(entry({ 'exam-days': undefined }), { matchSchedule: true }, viewer)).toBe(true);
  });
});

describe('country', () => {
  it('lets country win over only my country', () => {
    const paris = entry({ location: PARIS });
    expect(countryWanted(me, { ...ANY, country: 'FR', onlyMyCountry: true })).toBe('FR');
    expect(passes(paris, { country: 'FR', onlyMyCountry: true })).toBe(true);
    expect(passes(paris, { onlyMyCountry: true })).toBe(false);
    expect(passes(entry(), { onlyMyCountry: true })).toBe(true);
  });

  it('ignores only my country when the viewer has no home country', () => {
    const viewer = viewerOf(answers({ location: undefined }), NOW);
    expect(countryWanted(viewer, { ...ANY, onlyMyCountry: true })).toBeNull();
    expect(passes(entry({ location: PARIS }), { onlyMyCountry: true }, viewer)).toBe(true);
  });
});

describe('exams only', () => {
  it('never filters anyone by profession or education level', () => {
    const viewer = viewerOf(answers(), NOW);
    const people = [
      entry({ profession: { professionId: 'lawyer', educationLevelId: 'doctorate' } }),
      entry({ profession: { professionId: null, educationLevelId: null } }),
      entry({
        profession: { professionId: 'nurse', educationLevelId: 'bachelors' },
        visibility: {
          visibility: 'same-exam',
          showProfession: false,
          showEducationLevel: false,
          showExamDate: true,
        },
      }),
    ];
    expect(people.every((person) => passesFilters(person, viewer, ANY, NOW))).toBe(true);
  });
});

describe('facetsOf', () => {
  it('lists languages and countries by name with how many people have each', () => {
    const catalogue = {
      language: (code: string) => ({ fr: { name: 'French' }, en: { name: 'English' } })[code],
      countryName: (code: string) => ({ GB: 'United Kingdom', FR: 'France' })[code] ?? code,
    } as unknown as CatalogueSnapshot;
    const facets = facetsOf(
      [
        entry({ location: PARIS, 'study-style': { languages: ['fr', 'en', 'en'] } }),
        entry(),
        entry({ location: undefined, 'study-style': { languages: ['xx'] } }),
      ],
      catalogue,
    );
    expect(facets.languages).toEqual([
      { code: 'en', label: 'English', count: 2 },
      { code: 'fr', label: 'French', count: 1 },
      { code: 'xx', label: 'xx', count: 1 },
    ]);
    expect(facets.countries).toEqual([
      { code: 'FR', label: 'France', count: 1 },
      { code: 'GB', label: 'United Kingdom', count: 1 },
    ]);
  });
});

describe('sortEntries', () => {
  it('orders by completed sessions, then best match, then id', () => {
    const a = entry({}, { percent: 70 });
    const b = entry({}, { percent: 90 });
    const c = entry({}, { percent: 90 });
    const d = entry({}, { percent: 60 });
    const sessions = new Map([
      [a.member.user.id, 3],
      [d.member.user.id, 3],
    ]);
    const ids = (list: DiscoverEntry[]) => list.map((item) => item.member.user.id);
    expect(ids(sortEntries([d, c, b, a], 'sessions', sessions))).toEqual(ids([a, d, b, c]));
  });

  it('ranks Best match by shared exams, then the primary exam, then the score', () => {
    const oneOtherHigh = entry({}, { percent: 95, shared: ['gb-mrcp'], primaryShared: false });
    const onePrimary = entry({}, { percent: 40 });
    const twoShared = entry({}, { percent: 30, shared: ['a', 'b'], primaryShared: false });
    const related = entry({}, { percent: 99, kind: 'category' });

    expect(sortEntries([related, oneOtherHigh, onePrimary, twoShared], 'best')).toEqual([
      twoShared,
      onePrimary,
      oneOtherHigh,
      related,
    ]);
  });

  it('keeps the chosen order first for other sorts and breaks ties by shared exams', () => {
    const older = new Date(NOW.getTime() - 86_400_000);
    const newOne = entry({}, { percent: 40, shared: ['gb-mrcp'], primaryShared: false });
    const oldThree = entry({}, { percent: 90, shared: ['a', 'b', 'c'], createdAt: older });
    const oldOne = entry({}, { percent: 99, createdAt: older });

    expect(sortEntries([oldOne, oldThree, newOne], 'newest')).toEqual([newOne, oldThree, oldOne]);
    const offlineThree = entry({}, { percent: 10, shared: ['a', 'b', 'c'] });
    const onlineOne = entry({}, { percent: 10, online: true });
    const onlineTwo = entry({}, { percent: 10, online: true, shared: ['a', 'b'] });
    expect(sortEntries([offlineThree, onlineOne, onlineTwo], 'online')).toEqual([
      onlineTwo,
      onlineOne,
      offlineThree,
    ]);
  });

  it('puts people shown online first and everyone else as offline', () => {
    const offline = entry({}, { percent: 95 });
    const online = entry({}, { percent: 50, online: true });
    expect(sortEntries([offline, online], 'online')[0]).toBe(online);
  });
});

describe('visibleOnline', () => {
  const ctx = {
    now: NOW,
    settings: DEFAULT_MATCHING_SETTINGS,
  } as unknown as ViewContext;
  const active = { lastActiveAt: new Date(NOW.getTime() - 60_000), showOnlineStatus: true };

  it('follows Messages: both people must share their online status', () => {
    expect(visibleOnline(active, true, ctx)).toBe(true);
    expect(visibleOnline({ ...active, showOnlineStatus: false }, true, ctx)).toBe(false);
    expect(visibleOnline(active, false, ctx)).toBe(false);
  });

  it('is offline past the online window or when never seen', () => {
    expect(visibleOnline({ ...active, lastActiveAt: null }, true, ctx)).toBe(false);
    const old = new Date(NOW.getTime() - 60 * 60_000);
    expect(visibleOnline({ ...active, lastActiveAt: old }, true, ctx)).toBe(false);
  });
});

describe('exactFirst', () => {
  it('lists people sharing an exam before people on a related exam, keeping each order', () => {
    const relatedBest = entry({}, { percent: 90, kind: 'category' });
    const exactLow = entry({}, { percent: 30 });
    const relatedLow = entry({}, { percent: 20, kind: 'category' });
    const exactHigh = entry({}, { percent: 60 });

    const ordered = exactFirst([relatedBest, exactHigh, relatedLow, exactLow]);

    expect(ordered).toEqual([exactHigh, exactLow, relatedBest, relatedLow]);
  });
});

describe('recommendedFirst', () => {
  it('lists every shared exam before any related exam, each at or above the minimum first', () => {
    const relatedHigh = entry({}, { percent: 80, kind: 'category' });
    const exactHigh = entry({}, { percent: 50 });
    const relatedLow = entry({}, { percent: 30, kind: 'category' });
    const exactLow = entry({}, { percent: 20 });

    const ordered = recommendedFirst([relatedHigh, exactHigh, relatedLow, exactLow], 40);

    expect(ordered).toEqual([exactHigh, exactLow, relatedHigh, relatedLow]);
  });

  it('ranks more shared exams, then the primary exam, before the minimum score', () => {
    const oneOther = entry({}, { percent: 90, shared: ['gb-mrcp'], primaryShared: false });
    const onePrimary = entry({}, { percent: 30 });
    const three = entry({}, { percent: 20, shared: ['a', 'b', 'c'], primaryShared: false });
    const twoHigh = entry({}, { percent: 70, shared: ['a', 'b'] });
    const twoLow = entry({}, { percent: 35, shared: ['a', 'b'] });

    const ordered = recommendedFirst([oneOther, twoLow, onePrimary, three, twoHigh], 40);

    expect(ordered).toEqual([three, twoHigh, twoLow, onePrimary, oneOther]);
  });

  it('puts people at or above the minimum first, each part in the order given', () => {
    const low = entry({}, { percent: 35 });
    const high = entry({}, { percent: 72 });
    const edge = entry({}, { percent: 40 });
    const lower = entry({}, { percent: 20 });

    const ordered = recommendedFirst([low, high, lower, edge], 40);

    expect(ordered).toEqual([high, edge, low, lower]);
  });

  it('keeps everyone when nobody reaches the minimum', () => {
    const people = [entry({}, { percent: 30 }), entry({}, { percent: 10 })];

    expect(recommendedFirst(people, 90)).toEqual(people);
  });
});
