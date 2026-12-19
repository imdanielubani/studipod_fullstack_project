import { ACCENTED, UNACCENTED } from '../../shared/helpers/search-text';
import {
  bestRank,
  byRank,
  likeContains,
  MATCH_RANK,
  matchRank,
  normalise,
  searchWords,
} from './search-match';

describe('search matching', () => {
  it('compares in lower case without accents', () => {
    expect(normalise('Chloé ÖZDEMİR')).toBe('chloe ozdemir');
    expect(searchWords('  Sarah   sarah KELLY ')).toEqual(['sarah', 'kelly']);
  });

  it('ranks exact, then starts with, then word starts, then contains', () => {
    expect(matchRank('Anna Bell', 'anna bell')).toBe(MATCH_RANK.exact);
    expect(matchRank('Anna Bell', 'ANNA')).toBe(MATCH_RANK.startsWith);
    expect(matchRank('Zara Anna', 'anna')).toBe(MATCH_RANK.wordStarts);
    expect(matchRank('Bell Anna', 'anna bell')).toBe(MATCH_RANK.wordStarts);
    expect(matchRank('Hannah Bell', 'anna')).toBe(MATCH_RANK.contains);
    expect(matchRank('Final FRCA (Primary)', 'primary')).toBe(MATCH_RANK.wordStarts);
  });

  it('needs every word, accents ignored both ways', () => {
    expect(matchRank('Chloé Martin', 'chloe')).toBe(MATCH_RANK.startsWith);
    expect(matchRank('Chloe Martin', 'chloé')).toBe(MATCH_RANK.startsWith);
    expect(matchRank('Sarah Kelly', 'sarah zzz')).toBeNull();
    expect(matchRank('Sarah Kelly', '   ')).toBeNull();
  });

  it('takes the best of several fields and skips empty ones', () => {
    expect(bestRank([null, 'Hannah', 'Anna'], 'anna')).toBe(MATCH_RANK.exact);
    expect(bestRank([undefined, ''], 'anna')).toBeNull();
  });

  it('orders by rank, keeping the given order for ties', () => {
    expect(
      byRank([
        { row: 'c', rank: MATCH_RANK.contains },
        { row: 'a1', rank: MATCH_RANK.startsWith },
        { row: 'e', rank: MATCH_RANK.exact },
        { row: 'a2', rank: MATCH_RANK.startsWith },
      ]),
    ).toEqual(['e', 'a1', 'a2', 'c']);
  });

  it('escapes LIKE wildcards', () => {
    expect(likeContains('50%_a\\b')).toBe('%50\\%\\_a\\\\b%');
  });

  it('folds each accented letter to one plain letter for SQL', () => {
    expect([...UNACCENTED]).toHaveLength([...ACCENTED].length);
    expect(UNACCENTED).toMatch(/^[a-z]+$/);
  });
});
