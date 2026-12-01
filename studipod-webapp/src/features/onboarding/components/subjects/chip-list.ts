/** Case-insensitive identity of a chip ("pharmacology" matches "Pharmacology"). */
export function chipKey(value: string): string {
  return value.trim().toLocaleLowerCase('en-GB');
}

/**
 * Appends the trimmed value. Returns the same array when the value is empty or already
 * in the list (ignoring case), so callers can tell nothing was added.
 */
export function addChip(values: readonly string[], raw: string): readonly string[] {
  const value = raw.trim();
  if (!value) return values;
  const key = chipKey(value);
  if (values.some((existing) => chipKey(existing) === key)) return values;
  return [...values, value];
}

export function removeChip(values: readonly string[], index: number): readonly string[] {
  return values.filter((_, position) => position !== index);
}
