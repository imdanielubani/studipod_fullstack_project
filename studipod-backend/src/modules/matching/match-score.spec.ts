import { DEFAULT_MATCHING_SETTINGS } from './matching.constants';
import { availabilityDays, reasonsFor } from './match-reasons';
import {
  gmtLabel,
  monthLabel,
  ratingFor,
  scoreMatch,
  weightedPercent,
  type MatchAnswers,
  type ScoreContext,
} from './match-score';
import { localTime, utcOffsetHours } from './timezones';

const WINTER = new Date('2026-12-12T12:00:00Z');
const ctx: ScoreContext = {
  now: WINTER,
  examName: (id) => (id === 'gb-final-frca' ? 'Final FRCA' : id),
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

describe('scoreMatch', () => {
  it('is null without a shared exam', () => {
    const other = candidate({ exam: { exams: [{ examId: 'gb-primary-frca', month: null }] } });
    expect(scoreMatch(candidate(), other, weights, ctx)).toBeNull();
    expect(scoreMatch(candidate(), candidate(), weights, ctx, 'gb-primary-frca')).toBeNull();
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
    expect(byKey.exam).toMatchObject({ score: 70, detail: 'Same exam: Final FRCA' });
    expect(byKey.availability).toMatchObject({ score: 50, detail: '1 exam day in common' });
    expect(byKey.subjects).toMatchObject({ score: 50, detail: '1 subject in common' });
    expect(byKey.weakAreas).toMatchObject({ score: 0, detail: 'Not strong in your weak areas' });
    expect(byKey.timezone).toMatchObject({ score: 85, detail: '1 hour ahead of you' });
    expect(byKey).not.toHaveProperty('profession');
    // 25×70 + 25×50 + 20×50 + 20×0 + 10×85 = 4850
    expect(result?.percent).toBe(49);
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
    const reasons = reasonsFor(lawyer?.factors ?? [], weights, doctor);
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
    expect(scoreMatch(candidate(), other, examOnly, ctx)?.percent).toBe(70);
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

  it('describes availability and picks the strongest reasons', () => {
    expect(availabilityDays(candidate())).toBe('Tue & Thu evenings');
    expect(availabilityDays(candidate({ 'exam-days': { days: [] } }))).toBeNull();
    const reasons = reasonsFor(
      [
        { key: 'exam', score: 70, detail: 'Same exam: Final FRCA' },
        { key: 'availability', score: 100, detail: '2 exam days in common' },
        { key: 'subjects', score: 100, detail: '2 subjects in common' },
        { key: 'weakAreas', score: 0, detail: 'Not strong in your weak areas' },
        { key: 'timezone', score: 40, detail: '3 hours ahead of you' },
      ],
      weights,
      candidate(),
    );
    expect(reasons).toEqual([
      { kind: 'check', text: '2 subjects in common' },
      { kind: 'check', text: 'Same exam: Final FRCA' },
      { kind: 'time', text: 'Tue & Thu evenings' },
    ]);
  });

  it('leaves study days off the card when they hide when they are usually free', () => {
    const hidden = candidate({ visibility: { showAvailability: false } });
    const reasons = reasonsFor(
      [{ key: 'subjects', score: 100, detail: '2 subjects in common' }],
      weights,
      hidden,
    );
    expect(reasons).toEqual([{ kind: 'check', text: '2 subjects in common' }]);
  });
});
