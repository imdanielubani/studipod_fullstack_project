const PLACEHOLDER = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

/** The placeholder names used in a piece of text, in order, without repeats. */
export function placeholdersIn(value: string): string[] {
  return [...new Set([...value.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ''))];
}

/** Replaces {{name}} with its value; unknown names stay as written. */
export function fillPlaceholders(value: string, data: Readonly<Record<string, string>>): string {
  return value.replace(PLACEHOLDER, (whole, name: string) => data[name] ?? whole);
}

/** The text with `{{name}}` inserted at the selection, and where the cursor goes next. */
export function insertPlaceholder(
  value: string,
  name: string,
  selection: { start: number; end: number },
): { value: string; cursor: number } {
  const token = `{{${name}}}`;
  const start = Math.max(0, Math.min(selection.start, value.length));
  const end = Math.max(start, Math.min(selection.end, value.length));
  return { value: value.slice(0, start) + token + value.slice(end), cursor: start + token.length };
}
