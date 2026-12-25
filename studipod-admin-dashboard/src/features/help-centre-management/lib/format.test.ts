import { describe, expect, it } from 'vitest';

import { feedbackLine, sortArticles } from './format';

const stats = (helpful: number, notHelpful: number) => {
  const total = helpful + notHelpful;
  return {
    helpful,
    notHelpful,
    total,
    helpfulPercent: total === 0 ? null : Math.round((helpful / total) * 100),
  };
};

const rows = [
  { id: 'a', position: 0, feedback: stats(1, 3) },
  { id: 'b', position: 1, feedback: stats(0, 0) },
  { id: 'c', position: 2, feedback: stats(9, 1) },
  { id: 'd', position: 3, feedback: stats(4, 4) },
];
const ids = (list: { id: string }[]) => list.map((row) => row.id);

describe('feedbackLine', () => {
  it('reads the share of yes and the number of answers', () => {
    expect(feedbackLine(stats(9, 1))).toBe('90% found it helpful · 10 answers');
    expect(feedbackLine(stats(1, 0))).toBe('100% found it helpful · 1 answer');
    expect(feedbackLine(stats(0, 0))).toBe('No answers yet');
  });
});

describe('sortArticles', () => {
  it('keeps the order candidates see by default', () => {
    expect(ids(sortArticles([...rows].reverse(), 'order'))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('sorts by helpfulness with unanswered articles last', () => {
    expect(ids(sortArticles(rows, 'most-helpful'))).toEqual(['c', 'd', 'a', 'b']);
    expect(ids(sortArticles(rows, 'least-helpful'))).toEqual(['a', 'd', 'c', 'b']);
  });

  it('sorts by the number of answers and never changes the list it is given', () => {
    const before = ids(rows);
    expect(ids(sortArticles(rows, 'most-answers'))).toEqual(['c', 'd', 'a', 'b']);
    expect(ids(rows)).toEqual(before);
  });
});
