import { beforeEach, describe, expect, it } from 'vitest';

import {
  isPersonName,
  parseSearchTab,
  splitMatches,
} from '@/features/feed/components/people/people-logic';
import { useFeedCache } from '@/features/feed/lib/feed-cache';
import { FEED_PEOPLE } from '../../../support/fixtures/feed/sample-feed';

describe('search helpers', () => {
  beforeEach(() => {
    useFeedCache.getState().remember({ people: FEED_PEOPLE });
  });

  it('splits text around the search for highlighting, ignoring case', () => {
    expect(splitMatches('Pharmacology and pharmacology', 'pharmacology')).toEqual([
      { text: 'Pharmacology', isMatch: true },
      { text: ' and ', isMatch: false },
      { text: 'pharmacology', isMatch: true },
    ]);
    expect(splitMatches('a (b)', '(b)')).toEqual([
      { text: 'a ', isMatch: false },
      { text: '(b)', isMatch: true },
    ]);
    expect(splitMatches('text', '')).toEqual([{ text: 'text', isMatch: false }]);
  });

  it('tells the names of loaded people from topics', () => {
    expect(isPersonName('chidi okafor')).toBe(true);
    expect(isPersonName('oxygen cascade')).toBe(false);
  });

  it('reads the search tab from the address', () => {
    expect(parseSearchTab('people')).toBe('people');
    expect(parseSearchTab(['posts'])).toBe('posts');
    expect(parseSearchTab('nope')).toBe('top');
  });
});
