import type { QueryClient } from '@tanstack/react-query';

import { homeSummaryOptions } from '@/features/dashboard/hooks/use-home';
import { examFiltersOptions, myExamsOptions } from '@/features/examinations/hooks/use-exams';
import { isFeedLive } from '@/features/feed/api';
import {
  commentsOptions,
  feedPostOptions,
  homeFeedOptions,
  personPostsOptions,
  postingStatusOptions,
  profileOptions,
} from '@/features/feed/hooks/use-feed-queries';
import { useFeedCache } from '@/features/feed/lib/feed-cache';
import { ME_ID } from '@/features/feed/lib/sample-feed';
import {
  groupOptions,
  homeGroupsOptions,
  myGroupsOptions,
} from '@/features/groups/hooks/use-groups';
import {
  partnerRequestsOptions,
  partnersListOptions,
  partnersOverviewOptions,
} from '@/features/matching/hooks/use-partners';
import { conversationsOptions, threadOptions } from '@/features/messaging/hooks/use-messages';
import {
  notificationsFeedOptions,
  preferencesOptions,
} from '@/features/notifications/hooks/use-notifications';
import { onboardingProgressOptions } from '@/features/onboarding/hooks/use-onboarding';
import { sessionsSource } from '@/features/sessions/api';
import { sessionsOverviewOptions } from '@/features/sessions/hooks/use-sessions';

/*
 * What each main page asks the API for first, started as soon as a finger touches (or a mouse
 * hovers, or the keyboard focuses) a link to it, so the page usually renders from the cache.
 * Every entry uses the page's own query options (same keys, fetchers and staleTime), so a
 * fresh answer is never fetched twice. Only reads: nothing here changes data.
 */

type RouteParams = Readonly<Record<string, string>>;
type Prefetch = (queryClient: QueryClient, params: RouteParams) => void;

/** Only with an API (or its development mock): the built-in sample has nothing to load. */
export function canPrefetchData(): boolean {
  const source = sessionsSource();
  return source === 'http' || source === 'mock';
}

const sessions: Prefetch = (queryClient) =>
  void queryClient.prefetchQuery(sessionsOverviewOptions());

const home: Prefetch = (queryClient) => {
  sessions(queryClient, {});
  void queryClient.prefetchQuery(myExamsOptions());
  void queryClient.prefetchQuery(homeSummaryOptions());
  void queryClient.prefetchQuery(homeGroupsOptions());
  void queryClient.prefetchQuery(partnersOverviewOptions());
};

const feed: Prefetch = (queryClient) => {
  if (!isFeedLive()) return;
  void queryClient.prefetchInfiniteQuery(homeFeedOptions());
  void queryClient.prefetchQuery(postingStatusOptions());
};

/** A post's page: the post itself when the Feed hasn't loaded it, and its comments. */
const post: Prefetch = (queryClient, { postId = '' }) => {
  if (!isFeedLive() || !postId) return;
  if (!useFeedCache.getState().posts[postId])
    void queryClient.prefetchQuery(feedPostOptions(postId));
  void queryClient.prefetchQuery(commentsOptions(postId));
};

/** A profile's header and its grid of posts. */
const person: Prefetch = (queryClient, { personId = ME_ID }) => {
  if (!isFeedLive()) return;
  void queryClient.prefetchQuery(profileOptions(personId));
  void queryClient.prefetchInfiniteQuery(personPostsOptions(personId));
};

const partners: Prefetch = (queryClient) => {
  void queryClient.prefetchQuery(partnersOverviewOptions());
  void queryClient.prefetchQuery(partnersListOptions());
  void queryClient.prefetchQuery(partnerRequestsOptions());
};

const messages: Prefetch = (queryClient) => {
  void queryClient.prefetchQuery(conversationsOptions('all'));
  void queryClient.prefetchQuery(conversationsOptions('archived'));
  void queryClient.prefetchQuery(conversationsOptions('requests'));
};

/**
 * A conversation: the list around it and its newest messages. Reading them only marks them
 * delivered, which loading the conversation list (on screen wherever this link is) already did.
 */
const conversation: Prefetch = (queryClient, params) => {
  messages(queryClient, params);
  if (params.conversationId) void queryClient.prefetchQuery(threadOptions(params.conversationId));
};

const groups: Prefetch = (queryClient) => void queryClient.prefetchQuery(myGroupsOptions());

const group: Prefetch = (queryClient, { groupId }) => {
  if (groupId) void queryClient.prefetchQuery(groupOptions(groupId));
};

const myExams: Prefetch = (queryClient) => {
  void queryClient.prefetchQuery(myExamsOptions());
  void queryClient.prefetchQuery(examFiltersOptions());
};

const notifications: Prefetch = (queryClient) => {
  void queryClient.prefetchInfiniteQuery(notificationsFeedOptions());
  void queryClient.prefetchQuery(preferencesOptions());
};

/** Path patterns (`:name` is one segment) and what their page loads first. */
const ROUTE_PREFETCHES: readonly (readonly [pattern: string, prefetch: Prefetch])[] = [
  ['/home', home],
  ['/feed', feed],
  ['/feed/posts/:postId', post],
  ['/profile', person],
  ['/people/:personId', person],
  ['/partners', partners],
  ['/sessions', sessions],
  ['/calendar', sessions],
  ['/messages', messages],
  ['/messages/:conversationId', conversation],
  ['/groups', groups],
  ['/groups/:groupId', group],
  ['/exams', (queryClient) => void queryClient.prefetchQuery(examFiltersOptions())],
  ['/my-exams', myExams],
  ['/availability', (queryClient) => void queryClient.prefetchQuery(onboardingProgressOptions())],
  ['/notifications', notifications],
  ['/settings', (queryClient) => void queryClient.prefetchQuery(homeSummaryOptions())],
];

function segmentsOf(path: string): string[] {
  return path.split('/').filter(Boolean);
}

/** The pattern's `:name` values for this path, or null when it is another page. */
export function matchRoute(pattern: string, path: string): RouteParams | null {
  const expected = segmentsOf(pattern);
  const actual = segmentsOf(path);
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of expected.entries()) {
    const value = actual[index] ?? '';
    if (part.startsWith(':')) {
      try {
        params[part.slice(1)] = decodeURIComponent(value);
      } catch {
        return null;
      }
    } else if (part !== value) {
      return null;
    }
  }
  return params;
}

/** The path of an in-app link without its query or hash; null for other sites. */
function pathOf(href: string): string | null {
  if (!href.startsWith('/') || href.startsWith('//')) return null;
  return href.split(/[?#]/, 1)[0] ?? null;
}

/**
 * Starts loading what the page at `href` shows first. Returns whether that page has
 * anything to load. Safe to call often: fresh data is never fetched again.
 */
export function prefetchRouteData(queryClient: QueryClient, href: string): boolean {
  if (!canPrefetchData()) return false;
  const path = pathOf(href);
  if (path === null) return false;
  for (const [pattern, prefetch] of ROUTE_PREFETCHES) {
    const params = matchRoute(pattern, path);
    if (params) {
      prefetch(queryClient, params);
      return true;
    }
  }
  return false;
}
