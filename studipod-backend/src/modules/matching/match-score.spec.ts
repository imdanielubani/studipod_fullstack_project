import { DEFAULT_MATCHING_SETTINGS } from './matching.constants';
import { availabilityDays, reasonsFor, sharedExamsPhrase } from './match-reasons';
import {
  EXAM_FACTOR_SCORES,
  compareExamTier,
  primaryExamId,
  sharedExamIds,
  MAX_CATEGORY_PAIRINGS,
  examPairings,
  gmtLabel,
  monthLabel,
  ratingFor,
  scoreMatch,
  weightedPercent,
  type MatchAnswers,
  type MatchResult,
  type ScoreContext,
} from './match-score';
import { localTime, utcOffsetHours } from './timezones';

const WINTER = new Date('2026-12-12T12:00:00Z');
const EXAM_NAMES: Record<string, string> = {
  'gb-final-frca': 'Final FRCA',
  'gb-primary-frca': 'Primary FRCA',
  'gb-mrcp': 'MRCP Part 1',
};
/** Final and Primary FRCA are both Anaesthetics; MRCP has no category. */
const CATEGORIES: Record<string, { id: string; name: string }> = {
  'gb-final-frca': { id: 'anaesthetics', name: 'Anaesthetics' },
  'gb-primary-frca': { id: 'anaesthetics', name: 'Anaesthetics' },
};
const ctx: ScoreContext = {
  now: WINTER,
  examName: (id) => EXAM_NAMES[id] ?? id,
  examCategory: (id) => CATEGORIES[id] ?? null,
};
const weights = DEFAULT_MATCHING_SETTINGS.weights;

function candidate(overrides: Partial<MatchAnswers> = {}): MatchAnswers {
  return {
    location: { homeCountry: 'GB', timezone: 'Europe/London' },
    exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] },
    subjects: { subjects: ['Physiology', 'Pharmacology'], weakAreas: ['Pharmacology'] },
    'exam-days': {
      days: [
        { date: '2027-09-14', slot: 'evening' },
        { date: '2027-09-16', slot: 'evening' },
      ],
    },
    visibility: { showAvailability: true },
    ...overrides,
  };
}

const EVERYONE = { visibility: 'everyone', showAvailability: true } as const;

describe('scoreMatch', () => {
  it('is null without a shared exam or category', () => {
    const other = candidate({
      exam: { exams: [{ examId: 'gb-mrcp', month: null }] },
      visibility: EVERYONE,
    });
    expect(scoreMatch(candidate(), other, weights, ctx)).toBeNull();
    expect(scoreMatch(candidate(), candidate(), weights, ctx, 'gb-primary-frca')).toBeNull();
  });

  it('matches an exam in the same category, lower than the same exam', () => {
    const related = candidate({
      exam: { exams: [{ examId: 'gb-primary-frca', month: '2027-09' }] },
      visibility: EVERYONE,
    });
    const same = candidate({ visibility: EVERYONE });

    const category = scoreMatch(candidate(), related, weights, ctx);
    const exact = scoreMatch(candidate(), same, weights, ctx);

    expect(category).toMatchObject({
      examId: 'gb-final-frca',
      theirExamId: 'gb-primary-frca',
      kind: 'category',
    });
    expect(category?.factors.find((f) => f.key === 'exam')).toEqual({
      key: 'exam',
      score: EXAM_FACTOR_SCORES.categorySameMonth,
      detail: 'Related exam and month: Primary FRCA (Anaesthetics), Sep 2027',
    });
    expect(exact).toMatchObject({ theirExamId: 'gb-final-frca', kind: 'exact' });
    expect(exact?.percent).toBeGreaterThan(category?.percent ?? 100);
    expect(EXAM_FACTOR_SCORES.other).toBeGreaterThan(EXAM_FACTOR_SCORES.categorySameMonth);
  });

  it('scores a related exam without the same month at the lower category score', () => {
    const related = candidate({
      exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
      visibility: EVERYONE,
    });
    const exam = scoreMatch(candidate(), related, weights, ctx)?.factors.find(
      (f) => f.key === 'exam',
    );
    expect(exam).toMatchObject({
      score: EXAM_FACTOR_SCORES.category,
      detail: 'Related exam: Primary FRCA (Anaesthetics)',
    });
  });

  it('never matches by category someone who keeps to their own exam', () => {
    for (const visibility of ['same-exam', 'invite-only', undefined] as const) {
      const related = candidate({
        exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
        visibility: { visibility, showAvailability: true },
      });
      expect(scoreMatch(candidate(), related, weights, ctx)).toBeNull();
    }
  });

  it('picks a shared exam over a better scoring related one', () => {
    const mine = candidate({
      exam: {
        exams: [
          { examId: 'gb-final-frca', month: '2027-09' },
          { examId: 'gb-mrcp', month: null },
        ],
      },
    });
    // Same month on a related exam (50) would beat nothing; MRCP is shared exactly (80).
    const theirs = candidate({
      exam: {
        exams: [
          { examId: 'gb-primary-frca', month: '2027-09' },
          { examId: 'gb-mrcp', month: null },
        ],
      },
      visibility: EVERYONE,
    });
    expect(scoreMatch(mine, theirs, weights, ctx)).toMatchObject({
      examId: 'gb-mrcp',
      theirExamId: 'gb-mrcp',
      kind: 'exact',
    });
  });

  it('pairs only the chosen exam when one is given', () => {
    const theirs = candidate({
      exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
      visibility: EVERYONE,
    });
    expect(examPairings(candidate(), theirs, ctx, 'gb-final-frca')).toEqual([
      { examId: 'gb-final-frca', theirExamId: 'gb-primary-frca', kind: 'category' },
    ]);
    expect(examPairings(candidate(), theirs, ctx, 'gb-mrcp')).toEqual([]);
  });

  it('matches without categories only on the same exam', () => {
    const plain: ScoreContext = { now: WINTER, examName: ctx.examName };
    const related = candidate({
      exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
      visibility: EVERYONE,
    });
    expect(scoreMatch(candidate(), related, weights, plain)).toBeNull();
  });

  it('scores 1000 exams each in one category within the pairing cap', () => {
    const many = (prefix: string) =>
      Array.from({ length: 1000 }, (_, n) => ({ examId: `${prefix}-${n}`, month: null }));
    const wide: ScoreContext = {
      now: WINTER,
      examName: (id) => id,
      examCategory: () => ({ id: 'medicine', name: 'Medicine' }),
    };
    const mine = candidate({ exam: { exams: many('mine') } });
    const theirs = candidate({ exam: { exams: many('theirs') }, visibility: EVERYONE });
    expect(examPairings(mine, theirs, wide)).toHaveLength(MAX_CATEGORY_PAIRINGS);
    expect(scoreMatch(mine, theirs, weights, wide)?.kind).toBe('category');
  });

  it('scores a twin at the 99 ceiling with every factor full', () => {
    const twin = candidate({
      subjects: { subjects: ['Physiology', 'Pharmacology'], weakAreas: ['Physiology'] },
    });
    const result = scoreMatch(candidate(), twin, weights, ctx);
    expect(result?.percent).toBe(99);
    expect(result?.factors.map((factor) => [factor.key, factor.score])).toEqual([
      ['exam', 100],
      ['availability', 100],
      ['subjects', 100],
      ['weakAreas', 100],
      ['timezone', 100],
    ]);
    expect(result?.factors.find((f) => f.key === 'exam')?.detail).toBe(
      'Same exam and month: Final FRCA, Sep 2027',
    );
    expect(result?.factors.find((f) => f.key === 'weakAreas')?.detail).toBe(
      'Strong in Pharmacology, your weak area',
    );
  });

  it('weighs each factor and explains it', () => {
    const other = candidate({
      location: { homeCountry: 'NG', timezone: 'Africa/Lagos' },
      exam: { exams: [{ examId: 'gb-final-frca', month: null }] },
      subjects: { subjects: ['Physiology'], weakAreas: [] },
      'exam-days': { days: [{ date: '2027-09-14', slot: 'evening' }] },
    });
    const result = scoreMatch(candidate(), other, weights, ctx);
    const byKey = Object.fromEntries(result?.factors.map((f) => [f.key, f]) ?? []);
    // The viewer's primary exam without the same month: 90.
    expect(byKey.exam).toMatchObject({ score: 90, detail: 'Same exam: Final FRCA' });
    expect(byKey.availability).toMatchObject({ score: 50, detail: '1 study day in common' });
    expect(byKey.subjects).toMatchObject({ score: 50, detail: '1 subject in common' });
    expect(byKey.weakAreas).toMatchObject({ score: 0, detail: 'Not strong in your weak areas' });
    expect(byKey.timezone).toMatchObject({ score: 85, detail: '1 hour ahead of you' });
    expect(byKey).not.toHaveProperty('profession');
    // 25×90 + 25×50 + 20×50 + 20×0 + 10×85 = 5350
    expect(result?.percent).toBe(54);
  });

  it('stays neutral when answers are missing', () => {
    const other = candidate({ 'exam-days': undefined, location: undefined });
    const byKey = Object.fromEntries(
      scoreMatch(candidate(), other, weights, ctx)?.factors.map((f) => [f.key, f.score]) ?? [],
    );
    expect(byKey).toMatchObject({ availability: 50, timezone: 50 });
  });

  it('matches on exams only: profession never changes the score or the reasons', () => {
    const withProfession = (professionId: string | null, showProfession: boolean) =>
      ({
        ...candidate(),
        profession: { professionId, educationLevelId: 'postgraduate' },
        visibility: { showProfession, showAvailability: true },
      }) as MatchAnswers;
    const doctor = withProfession('medical-doctor', true);
    const results = [
      withProfession('medical-doctor', true),
      withProfession('lawyer', true),
      withProfession(null, true),
      withProfession('nurse', false),
    ].map((other) => scoreMatch(doctor, other, weights, ctx));
    for (const result of results) expect(result).toEqual(results[0]);
    expect(results[0]?.factors.map((factor) => factor.key)).toEqual([
      'exam',
      'availability',
      'subjects',
      'weakAreas',
      'timezone',
    ]);
    const lawyer = results[1];
    const reasons = lawyer ? reasonsFor(lawyer, weights, doctor, doctor, ctx) : [];
    expect(reasons.map((reason) => reason.text).join(' ')).not.toMatch(/profession/i);
  });

  it('uses the subjects of a later exam from My exams', () => {
    const mine = candidate({
      exam: {
        exams: [
          { examId: 'gb-final-frca', month: null },
          { examId: 'gb-mrcp', month: null, subjects: ['Cardiology'], weakAreas: [] },
        ],
      },
    });
    // Their first exam: its subjects are the `subjects` answer.
    const theirs = candidate({
      exam: { exams: [{ examId: 'gb-mrcp', month: null }] },
      subjects: { subjects: ['Cardiology'], weakAreas: [] },
    });
    const result = scoreMatch(mine, theirs, weights, ctx);
    expect(result?.examId).toBe('gb-mrcp');
    expect(result?.factors.find((f) => f.key === 'subjects')?.score).toBe(100);
  });

  it('follows the weights given', () => {
    const examOnly = {
      ...weights,
      exam: 100,
      availability: 0,
      subjects: 0,
      weakAreas: 0,
      timezone: 0,
    };
    const other = candidate({ exam: { exams: [{ examId: 'gb-final-frca', month: null }] } });
    expect(scoreMatch(candidate(), other, examOnly, ctx)?.percent).toBe(90);
  });
});

describe('helpers', () => {
  it('rates by the thresholds', () => {
    const ratings = DEFAULT_MATCHING_SETTINGS.ratings;
    expect([90, 85, 80, 75, 60, 59].map((p) => ratingFor(p, ratings))).toEqual([
      'excellent',
      'excellent',
      'veryGood',
      'veryGood',
      'good',
      'fair',
    ]);
  });

  it('caps the weighted percent at 99', () => {
    const full = (['exam', 'availability', 'subjects', 'weakAreas', 'timezone'] as const).map(
      (key) => ({ key, score: 100, detail: '' }),
    );
    expect(weightedPercent(full, weights)).toBe(99);
  });

  it('labels months, offsets and local times', () => {
    expect(monthLabel('2027-09')).toBe('Sep 2027');
    expect(monthLabel(null)).toBeNull();
    expect(gmtLabel(0)).toBe('GMT+0');
    expect(gmtLabel(-3.5)).toBe('GMT-3:30');
    expect(utcOffsetHours('Asia/Kolkata', WINTER)).toBe(5.5);
    expect(utcOffsetHours('Europe/London', new Date('2027-07-01T12:00:00Z'))).toBe(1);
    expect(utcOffsetHours('Not/AZone', WINTER)).toBeNull();
    expect(localTime('Africa/Lagos', WINTER)).toBe('13:00');
  });

  it('describes availability and picks the exam line and the strongest other reason', () => {
    expect(availabilityDays(candidate())).toBe('Tue & Thu evenings');
    expect(availabilityDays(candidate({ 'exam-days': { days: [] } }))).toBeNull();
    const reasons = reasonsFor(
      result([
        { key: 'exam', score: 70, detail: 'Same exam: Final FRCA' },
        { key: 'availability', score: 100, detail: '2 study days in common' },
        { key: 'subjects', score: 100, detail: '2 subjects in common' },
        { key: 'weakAreas', score: 80, detail: 'Strong in Pharmacology, your weak area' },
        { key: 'timezone', score: 40, detail: '3 hours ahead of you' },
      ]),
      weights,
      candidate({ exam: { exams: [{ examId: 'gb-final-frca', month: null }] } }),
      candidate(),
      ctx,
    );
    expect(reasons).toEqual([
      { kind: 'check', text: 'Also preparing for Final FRCA' },
      { kind: 'check', text: '2 subjects in common' },
      { kind: 'time', text: 'Tue & Thu evenings' },
    ]);
  });

  it('says the month when it is the same too', () => {
    const reasons = reasonsFor(result([]), weights, candidate(), candidate(), ctx);
    expect(reasons[0]).toEqual({
      kind: 'check',
      text: 'Also preparing for Final FRCA in Sep 2027',
    });
  });

  it('names the related exam and its category for a category match', () => {
    const related = candidate({ exam: { exams: [{ examId: 'gb-primary-frca', month: null }] } });
    const reasons = reasonsFor(
      result([], { theirExamId: 'gb-primary-frca', kind: 'category' }),
      weights,
      candidate(),
      related,
      ctx,
    );
    expect(reasons[0]).toEqual({
      kind: 'check',
      text: 'Preparing for a related exam: Primary FRCA (Anaesthetics)',
    });
  });

  it('leaves study days off the card when they hide when they are usually free', () => {
    const hidden = candidate({ visibility: { showAvailability: false } });
    const reasons = reasonsFor(
      result([{ key: 'subjects', score: 100, detail: '2 subjects in common' }]),
      weights,
      candidate({ exam: { exams: [{ examId: 'gb-final-frca', month: null }] } }),
      hidden,
      ctx,
    );
    expect(reasons).toEqual([
      { kind: 'check', text: 'Also preparing for Final FRCA' },
      { kind: 'check', text: '2 subjects in common' },
    ]);
  });
});

function result(
  factors: MatchResult['factors'],
  pairing: Partial<Pick<MatchResult, 'theirExamId' | 'kind'>> = {},
): MatchResult {
  const all = factors.length > 0 ? factors : [{ key: 'exam' as const, score: 70, detail: '' }];
  return {
    examId: 'gb-final-frca',
    theirExamId: 'gb-final-frca',
    kind: 'exact',
    percent: 60,
    factors: all,
    sharedExamIds: ['gb-final-frca'],
    primaryShared: true,
    ...pairing,
  };
}

const exams = (...ids: string[]) => ({
  exams: ids.map((examId) => ({ examId, month: null })),
});

describe('several exams: anyone sharing one is a match', () => {
  // The viewer: Final FRCA (primary, from onboarding), then Primary FRCA and MRCP from My exams.
  const mine = candidate({ exam: exams('gb-final-frca', 'gb-primary-frca', 'gb-mrcp') });

  it('matches someone sharing only the primary, only another exam, or all three', () => {
    for (const theirs of [
      exams('gb-final-frca'),
      exams('gb-mrcp'),
      exams('gb-mrcp', 'gb-final-frca', 'gb-primary-frca'),
      exams('gb-fficm', 'gb-primary-frca'),
    ]) {
      expect(scoreMatch(mine, candidate({ exam: theirs }), weights, ctx)?.kind).toBe('exact');
    }
  });

  it('names the primary exam when it is shared, whatever scores better', () => {
    // Same month on MRCP would score more there; the primary exam is still the one named.
    const theirs = candidate({
      exam: {
        exams: [
          { examId: 'gb-mrcp', month: '2027-09' },
          { examId: 'gb-final-frca', month: null },
        ],
      },
    });
    const me = candidate({
      exam: {
        exams: [
          { examId: 'gb-final-frca', month: '2027-03' },
          { examId: 'gb-mrcp', month: '2027-09' },
        ],
      },
    });
    expect(scoreMatch(me, theirs, weights, ctx)).toMatchObject({
      examId: 'gb-final-frca',
      sharedExamIds: ['gb-final-frca', 'gb-mrcp'],
      primaryShared: true,
    });
  });

  it('lists every shared exam in the viewer order, primary first, on any chosen exam', () => {
    const theirs = candidate({ exam: exams('gb-mrcp', 'gb-final-frca') });
    expect(sharedExamIds(mine, theirs)).toEqual(['gb-final-frca', 'gb-mrcp']);
    expect(scoreMatch(mine, theirs, weights, ctx, 'gb-mrcp')).toMatchObject({
      examId: 'gb-mrcp',
      sharedExamIds: ['gb-final-frca', 'gb-mrcp'],
      primaryShared: true,
    });
    expect(primaryExamId(mine)).toBe('gb-final-frca');
    expect(primaryExamId({})).toBeNull();
  });

  it('scores the primary 90, another exam 80, +10 for the month, +5 per extra shared, at most 100', () => {
    const examScore = (theirs: MatchAnswers, me: MatchAnswers = mine) =>
      scoreMatch(me, theirs, weights, ctx)?.factors.find((f) => f.key === 'exam');
    expect(examScore(candidate({ exam: exams('gb-final-frca') }))).toEqual({
      key: 'exam',
      score: 90,
      detail: 'Same exam: Final FRCA',
    });
    expect(examScore(candidate({ exam: exams('gb-mrcp') }))?.score).toBe(80);
    expect(examScore(candidate({ exam: exams('gb-mrcp', 'gb-primary-frca') }))).toEqual({
      key: 'exam',
      score: 85,
      detail: 'Same exam: Primary FRCA, and 1 more shared exam',
    });
    expect(
      examScore(candidate({ exam: exams('gb-final-frca', 'gb-primary-frca', 'gb-mrcp') })),
    ).toMatchObject({ score: 100, detail: 'Same exam: Final FRCA, and 2 more shared exams' });
    // The same month on the primary is already 100: extra exams can't pass it.
    const sameMonth = candidate({
      exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }, ...exams('gb-mrcp').exams] },
    });
    const meWithMonth = candidate({
      exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }, ...exams('gb-mrcp').exams] },
    });
    expect(examScore(sameMonth, meWithMonth)?.score).toBe(100);
    expect(EXAM_FACTOR_SCORES.other).toBeLessThan(EXAM_FACTOR_SCORES.primary);
    expect(EXAM_FACTOR_SCORES.category).toBeLessThan(EXAM_FACTOR_SCORES.other);
  });

  it('ranks more shared exams first, then the primary, and related matches last', () => {
    const tier = (kind: 'exact' | 'category', shared: string[], primaryShared: boolean) => ({
      kind,
      sharedExamIds: shared,
      primaryShared,
    });
    const items = [
      { name: 'related', ...tier('category', [], false) },
      { name: 'one other', ...tier('exact', ['gb-mrcp'], false) },
      { name: 'one primary', ...tier('exact', ['gb-final-frca'], true) },
      { name: 'three', ...tier('exact', ['a', 'b', 'c'], true) },
      { name: 'two others', ...tier('exact', ['gb-primary-frca', 'gb-mrcp'], false) },
      { name: 'two with primary', ...tier('exact', ['gb-final-frca', 'gb-mrcp'], true) },
    ];
    expect([...items].sort(compareExamTier).map((item) => item.name)).toEqual([
      'three',
      'two with primary',
      'two others',
      'one primary',
      'one other',
      'related',
    ]);
  });

  it('names up to two shared exams on the card, then how many more', () => {
    expect(sharedExamsPhrase(['Final FRCA'])).toBe('Final FRCA');
    expect(sharedExamsPhrase(['Final FRCA', 'Primary FRCA'])).toBe('Final FRCA and Primary FRCA');
    expect(sharedExamsPhrase(['Final FRCA', 'Primary FRCA', 'MRCP Part 1', 'FFICM'])).toBe(
      'Final FRCA, Primary FRCA and 2 more',
    );
    const theirs = candidate({ exam: exams('gb-primary-frca', 'gb-final-frca') });
    const match = scoreMatch(mine, theirs, weights, ctx);
    expect(match && reasonsFor(match, weights, mine, theirs, ctx)[0]).toEqual({
      kind: 'check',
      text: 'Also preparing for Final FRCA and Primary FRCA',
    });
  });
});
