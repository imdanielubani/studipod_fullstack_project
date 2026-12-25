/**
 * A small Markdown reader for legal documents: headings, paragraphs, bulleted and numbered
 * lists, quotes, rules, links, bold, italic and inline code. It returns plain data that
 * LegalMarkdown turns into React elements, so raw HTML in the text is only ever shown as
 * text, and links keep to http(s), mailto, tel and addresses on this site.
 */

export type MarkdownInline =
  | { readonly type: 'text'; readonly value: string }
  | { readonly type: 'strong'; readonly children: readonly MarkdownInline[] }
  | { readonly type: 'em'; readonly children: readonly MarkdownInline[] }
  | { readonly type: 'code'; readonly value: string }
  | { readonly type: 'link'; readonly href: string; readonly children: readonly MarkdownInline[] };

export type MarkdownBlock =
  | {
      readonly type: 'heading';
      readonly level: number;
      readonly children: readonly MarkdownInline[];
    }
  | { readonly type: 'paragraph'; readonly children: readonly MarkdownInline[] }
  | {
      readonly type: 'list';
      readonly ordered: boolean;
      readonly start: number;
      readonly items: readonly (readonly MarkdownInline[])[];
    }
  | { readonly type: 'quote'; readonly children: readonly MarkdownInline[] }
  | { readonly type: 'rule' };

const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const BULLET = /^ {0,3}[-*+]\s+(.*)$/;
const NUMBERED = /^ {0,3}(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const CONTINUATION = /^\s{2,}\S/;

const SAFE_SCHEME = /^(https?:|mailto:|tel:)/i;
const UNSAFE_CHARACTERS = /[\s\u0000-\u001f\u007f\\]/;
const ESCAPABLE = /[\\`*_[\]()#+\-.!>]/;

/** A link target that is safe to put in href, or null (then the words show as text). */
export function safeHref(raw: string): string | null {
  const url = raw.trim();
  if (!url || UNSAFE_CHARACTERS.test(url)) return null;
  if (SAFE_SCHEME.test(url)) return url;
  if (url.startsWith('#')) return url;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  return null;
}

type ListDraft = { ordered: boolean; start: number; items: string[] };

/** The blocks of a Markdown text, in order. */
export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let quote: string[] = [];
  let list: ListDraft | null = null;

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
    if (quote.length > 0) {
      blocks.push({ type: 'quote', children: parseInline(quote.join(' ')) });
      quote = [];
    }
    if (list) {
      blocks.push({
        type: 'list',
        ordered: list.ordered,
        start: list.start,
        items: list.items.map((item) => parseInline(item)),
      });
      list = null;
    }
  };

  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: 'heading',
        level: heading[1]!.length,
        children: parseInline(heading[2] ?? ''),
      });
      continue;
    }
    if (RULE.test(line)) {
      flush();
      blocks.push({ type: 'rule' });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      const ordered = numbered !== null;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, start: numbered ? Number(numbered[1]) : 1, items: [] };
      }
      list.items.push((bullet ? bullet[1] : numbered![2]) ?? '');
      continue;
    }
    if (list && CONTINUATION.test(line)) {
      const last = list.items.length - 1;
      list.items[last] = `${list.items[last]} ${line.trim()}`;
      continue;
    }
    const quoted = QUOTE.exec(line);
    if (quoted) {
      if (paragraph.length > 0 || list) flush();
      quote.push(quoted[1] ?? '');
      continue;
    }
    if (list || quote.length > 0) flush();
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

const isWordCharacter = (character: string | undefined) =>
  character !== undefined && /[\p{L}\p{N}]/u.test(character);
const isSpace = (character: string | undefined) => character === undefined || /\s/.test(character);

/** Where an emphasis run that opened with `marker` closes, or -1. */
function closingIndex(text: string, from: number, marker: string): number {
  const character = marker[0]!;
  let at = text.indexOf(marker, from);
  while (at !== -1) {
    const before = text[at - 1];
    const after = text[at + marker.length];
    const doubled = marker.length === 1 && (after === character || before === character);
    const intraword = character === '_' && isWordCharacter(after);
    if (!doubled && !intraword && !isSpace(before) && at > from) return at;
    at = text.indexOf(marker, at + (doubled ? 2 : 1));
  }
  return -1;
}

/** `[words](address)` starting at `at`, or null. */
function linkAt(text: string, at: number): { label: string; url: string; end: number } | null {
  const close = text.indexOf(']', at + 1);
  if (close === -1 || text[close + 1] !== '(') return null;
  const end = text.indexOf(')', close + 2);
  if (end === -1) return null;
  const target =
    text
      .slice(close + 2, end)
      .trim()
      .split(/\s+/)[0] ?? '';
  return { label: text.slice(at + 1, close), url: target.replace(/^<(.*)>$/, '$1'), end: end + 1 };
}

/** The inline parts of one block's text. */
export function parseInline(text: string): MarkdownInline[] {
  const parts: MarkdownInline[] = [];
  let buffer = '';
  const flushText = () => {
    if (buffer) parts.push({ type: 'text', value: buffer });
    buffer = '';
  };

  let index = 0;
  while (index < text.length) {
    const character = text[index]!;
    if (character === '\\' && ESCAPABLE.test(text[index + 1] ?? '')) {
      buffer += text[index + 1];
      index += 2;
      continue;
    }
    if (character === '`') {
      const end = text.indexOf('`', index + 1);
      if (end > index + 1) {
        flushText();
        parts.push({ type: 'code', value: text.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }
    if (character === '[') {
      const link = linkAt(text, index);
      if (link) {
        flushText();
        const href = safeHref(link.url);
        const children = parseInline(link.label);
        if (href) parts.push({ type: 'link', href, children });
        else parts.push(...children);
        index = link.end;
        continue;
      }
    }
    if (character === '*' || character === '_') {
      const marker = text[index + 1] === character ? `${character}${character}` : character;
      const start = index + marker.length;
      const opens =
        !isSpace(text[start]) && !(character === '_' && isWordCharacter(text[index - 1]));
      const close = opens ? closingIndex(text, start, marker) : -1;
      if (close !== -1) {
        flushText();
        const children = parseInline(text.slice(start, close));
        parts.push(marker.length === 2 ? { type: 'strong', children } : { type: 'em', children });
        index = close + marker.length;
        continue;
      }
    }
    buffer += character;
    index += 1;
  }
  flushText();
  return parts;
}

/** The text of a document without Markdown (for counts and summaries). */
export function plainText(parts: readonly MarkdownInline[]): string {
  return parts.map((part) => ('children' in part ? plainText(part.children) : part.value)).join('');
}
