/** A run of a message's words: plain text, or a web address that opens in a new tab. */
export type MessagePart =
  { kind: 'text'; text: string } | { kind: 'link'; text: string; href: string };

/**
 * Web addresses written in a message: `http://…`, `https://…` or a bare `www.…`. It never
 * starts inside a word, an email address or another address, so `mailto:a@www.x.com` and
 * `javascript:…` stay plain text.
 */
const ADDRESS = /(?<![\w.@/:%+-])(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

/** Punctuation that usually ends the sentence, not the address ("see www.x.com."). */
const TRAILING = /[.,;:!?*_~]+$/;

/** Drops a closing bracket the address didn't open ("(see https://x.com/a)"). */
function trimEnd(candidate: string): string {
  let end = candidate.replace(TRAILING, '');
  const closers: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  while (end.length > 0) {
    const last = end.at(-1) ?? '';
    const opener = closers[last];
    if (!opener) break;
    const opened = end.split(opener).length - 1;
    const closed = end.split(last).length - 1;
    if (closed <= opened) break;
    end = end.slice(0, -1).replace(TRAILING, '');
  }
  return end;
}

/** The address to open, or null when it isn't a safe http(s) web address. */
export function safeHrefOf(written: string): string | null {
  const withScheme = /^www\./i.test(written) ? `https://${written}` : written;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  // "www." alone, or a host without a dot, isn't somewhere to go.
  if (!url.hostname.includes('.') || url.hostname.endsWith('.')) return null;
  return url.href;
}

/**
 * Splits a message into text and links. Only http and https addresses become links (a bare
 * `www.` address opens over https); everything else, including `javascript:` and `data:`,
 * stays text. Joining every part's `text` gives back the message exactly.
 */
export function messageParts(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let from = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const start = match.index;
    const written = trimEnd(match[0]);
    const href = written ? safeHrefOf(written) : null;
    if (!href) continue;
    if (start > from) parts.push({ kind: 'text', text: text.slice(from, start) });
    parts.push({ kind: 'link', text: written, href });
    from = start + written.length;
  }
  if (from < text.length) parts.push({ kind: 'text', text: text.slice(from) });
  return parts;
}
