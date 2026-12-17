/** The most shared exams named on a card; the rest are "and 2 more" (as the API words it). */
export const MOST_SHARED_EXAMS_NAMED = 2;

/** Which "Also preparing for …" sentence to use, and its values. */
export type SharedExamsLine =
  | { key: 'sharedOne'; values: { first: string } }
  | { key: 'sharedTwo'; values: { first: string; second: string } }
  | { key: 'sharedMore'; values: { first: string; second: string; count: number } };

/**
 * "Also preparing for Final FRCA", "… Final FRCA and Primary FRCA", "… Final FRCA, Primary
 * FRCA and 2 more": the shared exams in your order (your primary first). Null for none.
 */
export function sharedExamsLine(names: readonly string[]): SharedExamsLine | null {
  const [first, second] = names;
  if (first === undefined) return null;
  if (second === undefined) return { key: 'sharedOne', values: { first } };
  if (names.length === MOST_SHARED_EXAMS_NAMED) {
    return { key: 'sharedTwo', values: { first, second } };
  }
  return {
    key: 'sharedMore',
    values: { first, second, count: names.length - MOST_SHARED_EXAMS_NAMED },
  };
}
