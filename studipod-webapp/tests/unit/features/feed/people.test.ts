import { describe, expect, it } from 'vitest';

import {
  editDistance,
  filterExams,
  isPersonName,
  parseSearchTab,
  parseSuggestedPreview,
  parseSuggestionFilter,
  searchFeed,
  splitMatches,
  suggestionsFor,
  suggestTerms,
} from '@/features/feed/components/people/people-logic';
import { MY_EXAMS, MY_POSTS } from '@/features/feed/lib/sample-feed';
import { withNewChat, withSharedPost } from '@/features/messaging/lib/sample-feed-messages';
import { SAMPLE_CONVERSATIONS } from '@/features/messaging/lib/sample-messages';

const NONE = {};

describe('suggestionsFor', () => {
  it('matches people by your exams only, never partners or you', () => {
    const { partners, everyone } = suggestionsFor({ exams: MY_EXAMS, blocked: NONE });
    const all = [...partners, ...everyone];
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((person) => MY_EXAMS.includes(person.exam))).toBe(true);
    expect(all.every((person) => person.relationship === 'none')).toBe(true);
    expect(partners.map((person) => person.id)).toContain('ifeoma-nwosu');
    // Joseph Adeyemi prepares for an exam you don't have.
    expect(all.map((person) => person.id)).not.toContain('joseph-adeyemi');
  });

  it('leaves out people you blocked and suggests nobody without exams', () => {
    const { partners } = suggestionsFor({ exams: MY_EXAMS, blocked: { 'ifeoma-nwosu': true } });
    expect(partners.map((person) => person.id)).not.toContain('ifeoma-nwosu');
    const none = suggestionsFor({ exams: [], blocked: NONE });
    expect(none.partners.length + none.everyone.length).toBe(0);
  });

  it('keeps AWS candidates only while AWS Solutions Architect is one of your exams', () => {
    const withAws = suggestionsFor({ exams: ['AWS Solutions Architect'], blocked: NONE });
    expect(withAws.everyone.map((person) => person.id)).toEqual(['marcus-green']);
    expect(withAws.partners).toEqual([]);
  });
});

describe('searchFeed', () => {
  const base = { myPosts: MY_POSTS, blocked: NONE, hidden: NONE, deleted: NONE };

  it('finds people by name, exam or bio and posts by caption', () => {
    const results = searchFeed({ ...base, query: 'oxygen cascade' });
    expect(results.posts.map((post) => post.id)).toContain('post-priya-cascade');
    const people = searchFeed({ ...base, query: 'pharmacology' }).people.map((person) => person.id);
    expect(people).toEqual(
      expect.arrayContaining(['chidi-okafor', 'ifeoma-nwosu', 'joseph-adeyemi', 'kemi-adeyemi']),
    );
    // Partners first; then people whose profile mentions it before people who only posted it.
    expect(people[0]).toBe('chidi-okafor');
    expect(people.indexOf('joseph-adeyemi')).toBeLessThan(people.indexOf('kemi-adeyemi'));
    const matches = searchFeed({ ...base, query: 'pharmacology' });
    expect([...matches.postAuthorIds]).toEqual(
      expect.arrayContaining(['ifeoma-nwosu', 'kemi-adeyemi']),
    );
    expect(matches.postAuthorIds.has('joseph-adeyemi')).toBe(false);
  });

  it('returns nothing for an empty search and hides blocked people, hidden and deleted posts', () => {
    expect(searchFeed({ ...base, query: '  ' })).toEqual({
      people: [],
      posts: [],
      postAuthorIds: new Set(),
    });
    const blocked = searchFeed({ ...base, query: 'Priya', blocked: { 'priya-shah': true } });
    expect(blocked.people).toEqual([]);
    expect(blocked.posts).toEqual([]);
    const hidden = searchFeed({ ...base, query: 'oxygen', hidden: { 'post-priya-cascade': true } });
    expect(hidden.posts.map((post) => post.id)).not.toContain('post-priya-cascade');
  });
});

describe('search helpers', () => {
  it('suggests close spellings when nothing matches', () => {
    expect(suggestTerms('pharmacokinetcs')).toEqual([
      'pharmacokinetics',
      'pharmacology',
      'drug doses',
    ]);
    expect(suggestTerms('')).toEqual([]);
    expect(suggestTerms('qqqqqqqqqqqqqqqqqqqq')).toEqual([]);
    expect(editDistance('kitten', 'sitting')).toBe(3);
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

  it('tells names from topics and filters the exam list', () => {
    expect(isPersonName('chidi okafor')).toBe(true);
    expect(isPersonName('oxygen cascade')).toBe(false);
    expect(filterExams('frca').map((exam) => exam.name)).toEqual(['Final FRCA', 'Primary FRCA']);
    expect(filterExams('').length).toBeGreaterThan(7);
  });

  it('reads tabs, filters and previews from the address', () => {
    expect(parseSearchTab('people')).toBe('people');
    expect(parseSearchTab(['posts'])).toBe('posts');
    expect(parseSearchTab('nope')).toBe('top');
    expect(parseSuggestionFilter('partners')).toBe('partners');
    expect(parseSuggestionFilter(undefined)).toBe('all');
    expect(parseSuggestedPreview('error')).toBe('error');
    expect(parseSuggestedPreview('x')).toBe('default');
  });
});

describe('Feed in Messages (sample)', () => {
  it('adds the shared post to Sarah Kelly’s chat', () => {
    const sarah = withSharedPost(SAMPLE_CONVERSATIONS).find((entry) => entry.id === 'sarah');
    const shared = sarah?.items.find((item) => item.kind === 'text' && item.sharedPost);
    expect(shared && shared.kind === 'text' ? shared.sharedPost?.postId : null).toBe(
      'post-chidi-ultrasound',
    );
    expect(sarah?.items.at(-1)?.kind).toBe('text');
  });

  it('empties Chidi Okafor’s chat as a fresh one', () => {
    const chidi = withNewChat(SAMPLE_CONVERSATIONS).find((entry) => entry.id === 'chidi');
    expect(chidi?.items).toEqual([]);
    expect(chidi?.isFreshChat).toBe(true);
    expect(chidi?.isNewPartner).toBe(false);
  });
});
