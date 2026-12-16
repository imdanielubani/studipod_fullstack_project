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
