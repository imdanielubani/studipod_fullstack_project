import { MAX_MY_EXAMS } from '../exams/exams.constants';
import { ONBOARDING_RULES } from './onboarding.constants';
import { rankSuggestions } from './onboarding-matching.service';

const scored = (percents: readonly number[]) =>
  percents.map((percent, index) => ({ other: `person-${index}`, percent }));

describe('rankSuggestions', () => {
  it('puts people at or above the minimum first, best match first', () => {
    const ranked = rankSuggestions(scored([45, 72, 40, 90]), 40, 3);
    expect(ranked.map((item) => item.percent)).toEqual([90, 72, 45]);
  });

  it('fills the list with the best of the rest when few reach the minimum', () => {
    const ranked = rankSuggestions(scored([31, 62, 38, 12]), 60, 3);
    expect(ranked.map((item) => item.percent)).toEqual([62, 38, 31]);
  });

  it('suggests people below the minimum rather than nobody', () => {
    const ranked = rankSuggestions(scored([22, 35]), 40, 3);
    expect(ranked.map((item) => item.other)).toEqual(['person-1', 'person-0']);
  });

  it('keeps at most the limit and is empty only when nobody shares an exam', () => {
    expect(rankSuggestions(scored([80, 70, 60, 50, 40]), 40, 3)).toHaveLength(3);
    expect(rankSuggestions(scored([]), 40, 3)).toEqual([]);
  });
});

describe('rankSuggestions with related exams', () => {
  it('suggests every shared exam before any related one, whatever the minimum', () => {
    const ranked = rankSuggestions(
      [
        { other: 'related-high', percent: 80, kind: 'category' as const },
        { other: 'exact-high', percent: 45, kind: 'exact' as const },
        { other: 'related-low', percent: 39, kind: 'category' as const },
        { other: 'exact-low', percent: 20, kind: 'exact' as const },
      ],
      40,
      4,
    );
    expect(ranked.map((item) => item.other)).toEqual([
      'exact-high',
      'exact-low',
      'related-high',
      'related-low',
    ]);
  });
});

describe('rankSuggestions with several exams', () => {
  it('suggests more shared exams first, then the primary exam, then the minimum and score', () => {
    const ranked = rankSuggestions(
      [
        { other: 'one-other', percent: 90, sharedExamIds: ['mrcp'], primaryShared: false },
        { other: 'one-primary', percent: 30, sharedExamIds: ['frca'], primaryShared: true },
        { other: 'related', percent: 99, kind: 'category' as const },
        { other: 'two', percent: 20, sharedExamIds: ['frca', 'mrcp'], primaryShared: true },
      ],
      40,
      4,
    );
    expect(ranked.map((item) => item.other)).toEqual([
      'two',
      'one-primary',
      'one-other',
      'related',
    ]);
  });
});

describe('exam limits', () => {
  it('picks one exam in onboarding and up to 1000 in My exams', () => {
    expect(ONBOARDING_RULES.maxExams).toBe(1);
    expect(MAX_MY_EXAMS).toBe(1000);
  });
});
