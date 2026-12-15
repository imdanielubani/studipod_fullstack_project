import { ONBOARDING_RULES } from './onboarding.constants';

// Settings › Profile "About you": plain text only. Stored trimmed, with tidy line breaks
// and no control characters; anything that looks like HTML (a tag or an entity) is refused,
// so nothing can be stored that a page would read as markup.

/** A tag (`<b>`, `</p>`, `<!--`, `<?`) or an entity (`&amp;`, `&#60;`, `&#x3c;`). */
const HTML = /<\/?[a-z!?][^>]*>|&(?:#\d+|#x[\da-f]+|[a-z]+);/i;
/** Zero-width characters and the line and paragraph separators. */
const INVISIBLE_CODES = new Set([0x200b, 0x200c, 0x200d, 0x2028, 0x2029, 0xfeff]);

/** Control characters except the line feed, and invisible ones. */
function isHidden(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return (code < 0x20 && code !== 0x0a) || code === 0x7f || INVISIBLE_CODES.has(code);
}

const MANY_BREAKS = /\n{3,}/g;
const TRAILING_SPACE = new RegExp('[ \\u00a0]+\\n', 'g');

/** The text as stored: line breaks kept (at most one blank line), the rest removed, trimmed. */
export function cleanAbout(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .split('')
    .filter((char) => !isHidden(char))
    .join('')
    .replace(TRAILING_SPACE, '\n')
    .replace(MANY_BREAKS, '\n\n')
    .trim();
}

/** True when the text contains an HTML tag or entity. */
export function looksLikeHtml(value: string): boolean {
  return HTML.test(value);
}

/** Plain text that fits: cleaned, not HTML, at most `maxAboutLength` characters. */
export function isValidAbout(value: string): boolean {
  const clean = cleanAbout(value);
  return clean.length <= ONBOARDING_RULES.maxAboutLength && !looksLikeHtml(clean);
}
