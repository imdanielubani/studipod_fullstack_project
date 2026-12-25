import type { Route } from 'next';

import { SHELL_ICONS, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { HELP_ROOT } from '@/features/settings/lib/sections';

export { lastUpdatedDay } from '@/features/legal/lib/legal-format';

/** A topic's icon, or a book for a name the webapp doesn't draw. */
export function topicIcon(icon: string): ShellIconName {
  return (SHELL_ICONS as readonly string[]).includes(icon) ? (icon as ShellIconName) : 'book';
}

export function helpArticleHref(slug: string): Route {
  return `${HELP_ROOT}/articles/${encodeURIComponent(slug)}` as Route;
}

export function helpTopicHref(key: string): Route {
  return `${HELP_ROOT}/topics/${encodeURIComponent(key)}` as Route;
}

/** Help addresses use lowercase words and hyphens; anything else can't be an article. */
export const HELP_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
