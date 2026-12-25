/** A text selection in the editor. */
export type Selection = { start: number; end: number };
export type Edit = { value: string; selection: Selection };

export type ToolbarAction = 'heading' | 'bold' | 'italic' | 'list' | 'link';

const wrap = (value: string, { start, end }: Selection, mark: string, fallback: string): Edit => {
  const chosen = value.slice(start, end) || fallback;
  const next = `${value.slice(0, start)}${mark}${chosen}${mark}${value.slice(end)}`;
  return {
    value: next,
    selection: { start: start + mark.length, end: start + mark.length + chosen.length },
  };
};

/** Each line the selection touches, with `prefix` added (or taken off when all have it). */
const prefixLines = (value: string, { start, end }: Selection, prefix: string): Edit => {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const nextBreak = value.indexOf('\n', end);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const lines = value.slice(lineStart, lineEnd).split('\n');
  const isOn = lines.every((line) => line.startsWith(prefix));
  const changed = lines
    .map((line) =>
      isOn ? line.slice(prefix.length) : `${prefix}${line.replace(/^#{1,6}\s+|^[-*]\s+/, '')}`,
    )
    .join('\n');
  const next = `${value.slice(0, lineStart)}${changed}${value.slice(lineEnd)}`;
  return { value: next, selection: { start: lineStart, end: lineStart + changed.length } };
};

/** The Markdown a toolbar button writes around the selection. */
export function applyToolbar(action: ToolbarAction, value: string, selection: Selection): Edit {
  switch (action) {
    case 'bold':
      return wrap(value, selection, '**', 'bold text');
    case 'italic':
      return wrap(value, selection, '_', 'italic text');
    case 'heading':
      return prefixLines(value, selection, '## ');
    case 'list':
      return prefixLines(value, selection, '- ');
    case 'link': {
      const label = value.slice(selection.start, selection.end) || 'link text';
      const url = 'https://';
      const inserted = `[${label}](${url})`;
      const next = `${value.slice(0, selection.start)}${inserted}${value.slice(selection.end)}`;
      const urlStart = selection.start + label.length + 3;
      return { value: next, selection: { start: urlStart, end: urlStart + url.length } };
    }
  }
}
