import type { Route } from 'next';

import type { ShellIconName } from '@/features/app-shell/components/shell-icon';

import { HELP_ROOT } from './sections';

export const HELP_TOPICS = [
  'getting-started',
  'sessions',
  'video',
  'partners',
  'billing',
  'account',
  'messages',
  'exams',
] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

export const TOPIC_ICONS: Record<HelpTopic, ShellIconName> = {
  'getting-started': 'user',
  sessions: 'calendar',
  video: 'video',
  partners: 'search-user',
  billing: 'card',
  account: 'settings',
  messages: 'message',
  exams: 'search',
};

export const HELP_ARTICLES = [
  'set-up-profile',
  'how-matching-works',
  'category-profession',
  'cancel-reschedule',
  'late-cancellation',
  'custom-length',
  'video-pause',
  'fix-camera',
  'block-report',
  'request-limits',
  'sort-filter',
  'check-video-minutes',
  'free-vs-plus',
  'get-invoice',
  'change-visibility',
  'delete-account',
  'archive-chats',
  'online-dots',
  'request-exam',
  'exam-categories',
] as const;
export type HelpArticleId = (typeof HELP_ARTICLES)[number];

type ArticleMeta = {
  topic: HelpTopic;
  related: readonly HelpArticleId[];
  /** Listed under its topic on the Help page (the rest are found by search or links). */
  isListed: boolean;
};

const meta = (
  topic: HelpTopic,
  related: readonly HelpArticleId[],
  isListed = true,
): ArticleMeta => ({ topic, related, isListed });

export const ARTICLE_META: Record<HelpArticleId, ArticleMeta> = {
  'set-up-profile': meta('getting-started', [
    'how-matching-works',
    'category-profession',
    'change-visibility',
  ]),
  'how-matching-works': meta('getting-started', ['sort-filter', 'set-up-profile', 'custom-length']),
  'category-profession': meta('getting-started', [
    'set-up-profile',
    'how-matching-works',
    'exam-categories',
  ]),
  'cancel-reschedule': meta('sessions', ['late-cancellation', 'custom-length', 'video-pause']),
  'late-cancellation': meta('sessions', ['cancel-reschedule', 'video-pause', 'block-report']),
  'custom-length': meta('sessions', [
    'cancel-reschedule',
    'category-profession',
    'how-matching-works',
  ]),
  'video-pause': meta('video', ['free-vs-plus', 'fix-camera', 'check-video-minutes']),
  'fix-camera': meta('video', ['video-pause', 'check-video-minutes', 'cancel-reschedule']),
  'block-report': meta('partners', ['request-limits', 'change-visibility', 'online-dots']),
  'request-limits': meta('partners', ['free-vs-plus', 'sort-filter', 'block-report']),
  'sort-filter': meta('partners', ['how-matching-works', 'request-limits', 'online-dots']),
  'free-vs-plus': meta('billing', ['check-video-minutes', 'get-invoice', 'request-limits']),
  'get-invoice': meta('billing', ['free-vs-plus', 'check-video-minutes', 'delete-account']),
  'check-video-minutes': meta('billing', ['free-vs-plus', 'video-pause', 'get-invoice'], false),
  'change-visibility': meta('account', ['online-dots', 'block-report', 'delete-account']),
  'delete-account': meta('account', ['change-visibility', 'get-invoice', 'set-up-profile']),
  'archive-chats': meta('messages', ['online-dots', 'block-report', 'change-visibility']),
  'online-dots': meta('messages', ['change-visibility', 'archive-chats', 'sort-filter']),
  'request-exam': meta('exams', ['exam-categories', 'how-matching-works', 'set-up-profile']),
  'exam-categories': meta('exams', ['request-exam', 'category-profession', 'set-up-profile']),
};

export function isHelpArticle(value: string): value is HelpArticleId {
  return (HELP_ARTICLES as readonly string[]).includes(value);
}

export function isHelpTopic(value: string): value is HelpTopic {
  return (HELP_TOPICS as readonly string[]).includes(value);
}

export function articlesIn(topic: HelpTopic, { listedOnly = true } = {}): HelpArticleId[] {
  return HELP_ARTICLES.filter(
    (id) => ARTICLE_META[id].topic === topic && (!listedOnly || ARTICLE_META[id].isListed),
  );
}

export const HELP_CONTACT = `${HELP_ROOT}/contact` as Route;

/** A support ticket's conversation (in-app notifications and reply emails open it too). */
export function ticketHref(ticketId: string): Route {
  return `${HELP_CONTACT}/tickets/${encodeURIComponent(ticketId)}` as Route;
}

export function articleHref(id: HelpArticleId): Route {
  return `${HELP_ROOT}/articles/${id}` as Route;
}

export function topicHref(topic: HelpTopic): Route {
  return `${HELP_ROOT}/topics/${topic}` as Route;
}

export function searchHref(query: string): Route {
  const trimmed = query.trim();
  return (trimmed ? `${HELP_ROOT}?q=${encodeURIComponent(trimmed)}` : HELP_ROOT) as Route;
}

export type ArticleText = {
  title: string;
  summary: string;
  sections: readonly { title: string; body: string }[];
};

/**
 * Articles matching every word of a query, in catalogue order. Titles, summaries and
 * section text are searched, ignoring case.
 */
export function searchArticles(
  query: string,
  textOf: (id: HelpArticleId) => ArticleText,
): HelpArticleId[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return HELP_ARTICLES.filter((id) => {
    const text = textOf(id);
    const haystack = [text.title, text.summary, ...text.sections.flatMap((s) => [s.title, s.body])]
      .join(' ')
      .toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
