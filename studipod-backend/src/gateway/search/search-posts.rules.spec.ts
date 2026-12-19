import { MATCH_RANK } from './search-match';
import { captionSnippet, postRank, SNIPPET_MAX } from './search-posts.rules';

describe('captionSnippet', () => {
  it('keeps a short caption whole, on one line', () => {
    expect(captionSnippet('  Anatomy\n\nflashcards  tonight ', ['anatomy'])).toBe(
      'Anatomy flashcards tonight',
    );
  });

  it('cuts a long caption around the first word searched for', () => {
    const caption = `${'Lots of words before the part that matters. '.repeat(6)}Cardiology notes for the viva are here ${'and many more words after it. '.repeat(6)}`;
    const snippet = captionSnippet(caption, ['cardiology']);
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippet).toContain('Cardiology notes');
    expect(snippet.length).toBeLessThanOrEqual(SNIPPET_MAX + 2);
  });

  it('finds the match with accents ignored', () => {
    const caption = `${'x '.repeat(80)}Revision with Chloé tonight ${'y '.repeat(80)}`;
    expect(captionSnippet(caption, ['chloe'])).toContain('Chloé');
  });

  it('starts at the beginning when nothing in the caption matched', () => {
    const caption = 'word '.repeat(60);
    const snippet = captionSnippet(caption, ['sarah']);
    expect(snippet.startsWith('word')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
  });
});

describe('postRank', () => {
  const author = { firstName: 'Chloé', lastName: 'Okafor' };

  it('ranks by the better of caption and author name', () => {
    expect(postRank({ text: 'Pharmacology quiz', author }, 'pharm')).toBe(MATCH_RANK.startsWith);
    expect(postRank({ text: 'Quiz tonight', author }, 'chloe okafor')).toBe(MATCH_RANK.exact);
  });

  it('counts words split between caption and name as containing them', () => {
    expect(postRank({ text: 'Quiz tonight', author }, 'quiz chloe')).toBe(MATCH_RANK.contains);
  });

  it('refuses a post missing a word', () => {
    expect(postRank({ text: 'Quiz tonight', author }, 'quiz sarah')).toBeNull();
  });
});
