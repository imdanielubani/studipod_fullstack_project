import { numericDate } from '@/lib/utilities/date-preferences';

const DAY_MONTH_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * When a document was last updated: "1 Nov 2026" (as on the other Settings screens), or
 * "01/11/2026" and "2026-11-01" in the date formats chosen in Settings › Language & region.
 */
export function lastUpdatedDay(publishedAt: string): string {
  const date = new Date(publishedAt);
  const numeric = numericDate(date);
  if (numeric) return numeric;
  return (
    DAY_MONTH_YEAR.formatToParts(date)
      .filter((part) => part.type !== 'literal')
      // Newer ICU writes "Sept"; the design uses three letters for every month.
      .map((part) => (part.type === 'month' ? part.value.slice(0, 3) : part.value))
      .join(' ')
  );
}

/** The newest "last updated" of a list of documents, or null for none. */
export function newestPublishedAt(documents: readonly { publishedAt: string }[]): string | null {
  return documents.reduce<string | null>(
    (newest, document) =>
      newest === null || Date.parse(document.publishedAt) > Date.parse(newest)
        ? document.publishedAt
        : newest,
    null,
  );
}
