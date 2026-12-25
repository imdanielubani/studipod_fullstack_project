import type { HelpArticleSummary } from '../api/contract';

export {
  bytesOf,
  formatDay,
  formatDayTime,
  sizeLine,
} from '@/features/legal-management/lib/format';
import { formatDay } from '@/features/legal-management/lib/format';

/** "Edited 20 Dec 2026 by Amara Obi", or "Starting text" before anyone edits it. */
export function editedLine(
  row: Pick<HelpArticleSummary, 'draftUpdatedAt' | 'draftUpdatedBy'>,
): string {
  return row.draftUpdatedBy
    ? `Edited ${formatDay(row.draftUpdatedAt)} by ${row.draftUpdatedBy}`
    : 'Starting text, not edited yet';
}

/** "Version 2, published 20 Dec 2026", or "Not published". */
export function publishedLine(
  row: Pick<HelpArticleSummary, 'publishedVersion' | 'publishedAt' | 'publishedBy'>,
): string {
  if (row.publishedVersion === null || row.publishedAt === null) return 'Not published';
  const by = row.publishedBy ? ` by ${row.publishedBy}` : '';
  return `Version ${row.publishedVersion}, published ${formatDay(row.publishedAt)}${by}`;
}

/** The list with the item at `index` moved one place up (-1) or down (+1). */
export function moved<T>(items: readonly T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
