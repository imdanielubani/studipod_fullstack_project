import { fullName } from '../../modules/matching/matching-pool.service';
import { bestRank, MATCH_RANK, matchRank, normalise, type MatchRank } from './search-match';

/** The longest caption piece a post result shows. */
export const SNIPPET_MAX = 120;
/** Words kept before the first match when a long caption is cut. */
const LEAD_CHARACTERS = 30;

/**
 * A caption as one line, cut to `SNIPPET_MAX` characters around the first word searched for,
 * so the match can be highlighted. Cut ends get "…". Accents are ignored when finding the
 * match, the same as ranking.
 */
export function captionSnippet(caption: string, words: readonly string[]): string {
  const line = caption.replace(/\s+/g, ' ').trim();
  if (line.length <= SNIPPET_MAX) return line;
  const folded = foldedSameLength(line);
  const hits = words
    .map((word) => folded.indexOf(word))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b);
  const hit = hits[0] ?? 0;
  let start = Math.max(0, hit - LEAD_CHARACTERS);
  if (start > 0) {
    const space = line.indexOf(' ', start);
    if (space >= 0 && space < hit) start = space + 1;
  }
  const end = Math.min(line.length, start + SNIPPET_MAX);
  let piece = line.slice(start, end);
  if (end < line.length) {
    const space = piece.lastIndexOf(' ');
    if (space > SNIPPET_MAX / 2) piece = piece.slice(0, space);
  }
  return `${start > 0 ? '…' : ''}${piece.trim()}${end < line.length ? '…' : ''}`;
}

/** `normalise` letter by letter, so positions in the result match the original line. */
function foldedSameLength(line: string): string {
  return [...line]
    .map((letter) => {
      const plain = normalise(letter);
      return plain.length === letter.length ? plain : letter.toLocaleLowerCase('en-GB');
    })
    .join('');
}

/**
 * How well a post matches: the better of its caption and its author's name; when the words
 * are split between the two, it merely contains them.
 */
export function postRank(
  post: { text: string; author: { firstName: string; lastName: string } },
  query: string,
): MatchRank | null {
  const name = fullName(post.author);
  const best = bestRank([post.text, name], query);
  if (best !== null) return best;
  return matchRank(`${post.text} ${name}`, query) === null ? null : MATCH_RANK.contains;
}
