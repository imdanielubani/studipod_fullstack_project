/**
 * @mentions in study group chats. The composer suggests the group's members after "@",
 * writes "@Full Name" into the message and sends their ids; the API keeps a mention only when
 * "@Full Name" is still in the text (any case, not running on into another word). These
 * helpers follow the same rule, so what people read and who is told always agree.
 */

import { MESSAGE_MENTIONS_MAX, type MessageMention } from '../api/contract';

/** Someone who can be mentioned: a member of the group (never you), by full name. */
export type MentionCandidate = {
  id: string;
  name: string;
  initials?: string;
  avatarUrl?: string | null;
};

/** A mention on a message, as the API sends it. */
export type Mention = MessageMention;
/** The most suggestions shown at once. */
export const SUGGESTIONS_MAX = 6;
/** Longest text after "@" still read as a name being typed. */
const QUERY_MAX = 40;

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
/** What a name being typed may hold: letters, apostrophes, hyphens and single spaces. */
const NAME_SO_FAR = /^[\p{L}\p{M}'’-]*(?: [\p{L}\p{M}'’-]*)*$/u;

/** The "@name" being typed just before the caret: where its "@" is and the words after it. */
export type MentionQuery = { start: number; query: string };

/**
 * The mention being typed at the caret, or null. The "@" starts the text or follows a space,
 * a line break or an opening bracket (so "name@example.com" isn't one), and what follows is
 * a name so far: letters with single spaces, at most 40 characters.
 */
export function mentionQueryAt(text: string, caret: number): MentionQuery | null {
  const before = text.slice(0, caret);
  const start = before.lastIndexOf('@');
  if (start < 0) return null;
  const previous = start === 0 ? '' : before.charAt(start - 1);
  if (previous && !/[\s([{"'“‘]/u.test(previous)) return null;
  const query = before.slice(start + 1);
  if (query.length > QUERY_MAX || query.includes('  ') || !NAME_SO_FAR.test(query)) return null;
  return { start, query };
}

const fold = (value: string) => value.toLocaleLowerCase('en-GB');

/**
 * Members whose first or last name (any word of the name), or whole name, starts with what
 * was typed, in the order given; everyone when nothing was typed yet. At most `max`.
 */
export function filterCandidates(
  candidates: readonly MentionCandidate[],
  query: string,
  max = SUGGESTIONS_MAX,
): MentionCandidate[] {
  const typed = fold(query.trim());
  const matches = typed
    ? candidates.filter((candidate) => {
        const name = fold(candidate.name);
        return name.startsWith(typed) || name.split(/\s+/).some((word) => word.startsWith(typed));
      })
    : candidates;
  return matches.slice(0, max);
}

/**
 * Puts "@Full Name " in place of the "@name" typed before the caret. Returns the new text and
 * where the caret goes (after the space).
 */
export function insertMention(
  text: string,
  at: MentionQuery,
  caret: number,
  name: string,
): { text: string; caret: number } {
  const after = text.slice(caret).replace(/^ /, '');
  const written = `@${name} `;
  return { text: `${text.slice(0, at.start)}${written}${after}`, caret: at.start + written.length };
}

/** Whether "@Full Name" is in the text: any case, not followed by a letter or digit. */
export function mentionsName(text: string, name: string): boolean {
  return mentionRanges(text, name).length > 0;
}

/** Where "@Full Name" is written in the text, as [start, end) pairs. */
function mentionRanges(text: string, name: string): [number, number][] {
  if (!name) return [];
  const haystack = fold(text);
  const needle = fold(`@${name}`);
  const ranges: [number, number][] = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return ranges;
    const end = at + needle.length;
    const next = text.charAt(end);
    if (!next || !LETTER_OR_DIGIT.test(next)) ranges.push([at, end]);
    from = at + 1;
  }
}

/**
 * The ids to send: people picked from the suggestions whose "@Full Name" is still in the text,
 * in the order picked, without repeats, at most 10.
 */
export function mentionIdsFor(text: string, picked: readonly MentionCandidate[]): string[] {
  const ids: string[] = [];
  for (const candidate of picked) {
    if (ids.length >= MESSAGE_MENTIONS_MAX) break;
    if (!ids.includes(candidate.id) && mentionsName(text, candidate.name)) ids.push(candidate.id);
  }
  return ids;
}

/** A run of a message's words: plain, or a mention ("@Sarah Okafor"), marked when it's you. */
export type MentionPart =
  { kind: 'text'; text: string } | { kind: 'mention'; text: string; isMe: boolean };

/**
 * Splits text into plain runs and the mentions in `mentions` (longest names first, so
 * "@Ben Taylor Smith" wins over "@Ben Taylor"). Joining every part's `text` gives back the
 * text exactly.
 */
export function mentionParts(text: string, mentions: readonly Mention[]): MentionPart[] {
  if (mentions.length === 0 || !text.includes('@')) return text ? [{ kind: 'text', text }] : [];
  const byLength = [...mentions].sort((a, b) => b.name.length - a.name.length);
  const taken: { start: number; end: number; isMe: boolean }[] = [];
  for (const mention of byLength) {
    for (const [start, end] of mentionRanges(text, mention.name)) {
      if (taken.some((range) => start < range.end && end > range.start)) continue;
      taken.push({ start, end, isMe: mention.isMe });
    }
  }
  taken.sort((a, b) => a.start - b.start);
  const parts: MentionPart[] = [];
  let from = 0;
  for (const range of taken) {
    if (range.start > from) parts.push({ kind: 'text', text: text.slice(from, range.start) });
    parts.push({ kind: 'mention', text: text.slice(range.start, range.end), isMe: range.isMe });
    from = range.end;
  }
  if (from < text.length) parts.push({ kind: 'text', text: text.slice(from) });
  return parts;
}
