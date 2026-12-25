import type { HelpArticleSummary, HelpFeedbackStats } from '../api/contract';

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

/** "82% found it helpful · 50 answers", or "No answers yet". */
export function feedbackLine(stats: HelpFeedbackStats): string {
  if (stats.total === 0 || stats.helpfulPercent === null) return 'No answers yet';
  const answers = stats.total === 1 ? '1 answer' : `${stats.total} answers`;
  return `${stats.helpfulPercent}% found it helpful · ${answers}`;
}

export const ARTICLE_SORTS = [
  { value: 'order', label: 'Order candidates see' },
  { value: 'most-helpful', label: 'Most helpful' },
  { value: 'least-helpful', label: 'Least helpful' },
  { value: 'most-answers', label: 'Most answers' },
] as const;
export type ArticleSort = (typeof ARTICLE_SORTS)[number]['value'];

type Sortable = { position: number; feedback: HelpFeedbackStats };

/**
 * The articles in the chosen order, as a new list. By helpfulness, articles nobody has
 * answered yet come last; ties keep the order candidates see.
 */
export function sortArticles<T extends Sortable>(articles: readonly T[], sort: ArticleSort): T[] {
  const byPosition = (a: T, b: T) => a.position - b.position;
  const percent = (row: T) => row.feedback.helpfulPercent;
  const compare: Record<ArticleSort, (a: T, b: T) => number> = {
    order: byPosition,
    'most-answers': (a, b) => b.feedback.total - a.feedback.total || byPosition(a, b),
    'most-helpful': (a, b) => helpfulness(percent(a), percent(b), -1) || byPosition(a, b),
    'least-helpful': (a, b) => helpfulness(percent(a), percent(b), 1) || byPosition(a, b),
  };
  return [...articles].sort(compare[sort]);
}

function helpfulness(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return (a - b) * direction;
}
