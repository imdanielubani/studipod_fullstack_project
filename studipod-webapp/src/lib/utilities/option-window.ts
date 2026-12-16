/**
 * A long option list (a candidate may have up to 1000 exams) is never rendered whole: the
 * menu shows the options matching the search, at most `max` of them. Typing narrows the
 * rest. Give the field the chosen option separately (SelectField `selectedOption`) so it
 * can still show its name.
 */
export type OptionWindow<T> = {
  options: readonly T[];
  /** Matching options left out; search to reach them. */
  hidden: number;
};

export function optionWindow<T extends { label: string }>(
  options: readonly T[],
  query: string,
  max: number,
): OptionWindow<T> {
  const needle = query.trim().toLocaleLowerCase();
  const matching = needle
    ? options.filter((option) => option.label.toLocaleLowerCase().includes(needle))
    : options;
  return { options: matching.slice(0, max), hidden: Math.max(0, matching.length - max) };
}
