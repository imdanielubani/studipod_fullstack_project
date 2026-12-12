import type { TemplateField } from '../api/contract';

/**
 * Message wording is stored with `{{firstName}}` placeholders and edited with the
 * readable labels the design uses (`{first name}`).
 */
const STORED = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;
const DISPLAYED = /\{([^{}]*)\}/g;

/** `Hi {{firstName}}` → `Hi {first name}`; unknown names keep their key. */
export function toDisplayText(text: string, fields: ReadonlyArray<TemplateField>): string {
  return text.replace(STORED, (_whole, key: string) => {
    const field = fields.find((item) => item.key === key);
    return `{${field?.label ?? key}}`;
  });
}

const normalise = (label: string) => label.trim().toLowerCase().replace(/\s+/g, ' ');

/** The `{…}` names in the text that aren't fields of this message, in order, without repeats. */
export function unknownFieldsIn(text: string, fields: ReadonlyArray<TemplateField>): string[] {
  const known = new Set(fields.flatMap((field) => [normalise(field.label), field.key]));
  const names = [...text.matchAll(DISPLAYED)].map((match) => match[1] ?? '');
  return [...new Set(names.filter((name) => !known.has(normalise(name))))];
}

/** True when a `{` or `}` is left without its partner. */
export function hasStrayBrace(text: string): boolean {
  return /[{}]/.test(text.replace(DISPLAYED, ''));
}

/** `Hi {first name}` → `Hi {{firstName}}`. Call after checking for unknown fields. */
export function toStoredText(text: string, fields: ReadonlyArray<TemplateField>): string {
  return text.replace(DISPLAYED, (whole, name: string) => {
    const wanted = normalise(name);
    const field = fields.find((item) => normalise(item.label) === wanted || item.key === name);
    return field ? `{{${field.key}}}` : whole;
  });
}

/** The wording as a candidate sees it, with each field's example filled in. */
export function fillExamples(text: string, fields: ReadonlyArray<TemplateField>): string {
  return text.replace(DISPLAYED, (whole, name: string) => {
    const wanted = normalise(name);
    const field = fields.find((item) => normalise(item.label) === wanted || item.key === name);
    return field ? field.example : whole;
  });
}

/** The text with `{label}` inserted at the selection, and where the cursor goes next. */
export function insertField(
  value: string,
  label: string,
  selection: { start: number; end: number },
): { value: string; cursor: number } {
  const token = `{${label}}`;
  const start = Math.max(0, Math.min(selection.start, value.length));
  const end = Math.max(start, Math.min(selection.end, value.length));
  return { value: value.slice(0, start) + token + value.slice(end), cursor: start + token.length };
}
