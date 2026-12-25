'use client';

import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Route } from 'next';
import { useFormatter, useTimeZone, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { useDebouncedValue } from '@/features/onboarding/components/profession/use-debounced-value';
import { loadHelpApi, type HelpSearchHit } from '@/features/help/api';
import { helpArticleHref } from '@/features/help/lib/help-format';
import { toneFor } from '@/features/matching/lib/discover-filters';

import {
  isSearchLive,
  loadSearchApi,
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type RemoteSearch,
  type RemoteSearchItem,
  type RemoteSearchSection,
  type RemoteSearchType,
} from '../api/search-api';
import { SHELL_ROUTES } from './navigation';
import { inSectionOrder, SAMPLE_SEARCH_RESULTS, searchResults, type SearchResult } from './search';
import { useLocalSearchItems } from './search-local';
import { dayPartsAt, numericDay } from '@/lib/utilities/date-preferences';

/** Typing pauses this long before the server is asked. */
export const SEARCH_DEBOUNCE_MS = 200;
/** Results per server section: the pop-up shows 5, the Search page 10 (then "Show more"). */
export const PALETTE_LIMIT = 5;
export const PAGE_LIMIT = 10;
const STALE_MS = 30_000;

export const searchKeys = {
  all: ['search'] as const,
  query: (q: string, limit: number) => ['search', q, limit] as const,
  help: (q: string, limit: number) => ['search', 'help', q, limit] as const,
  more: (q: string, type: RemoteSearchType, cursor: string) =>
    ['search', 'more', q, type, cursor] as const,
};

/** Wording the server's results need on screen. */
export type RemoteLabels = {
  relation: (relation: 'connected' | 'requested' | 'received') => string;
  chat: (kind: 'direct' | 'group') => string;
  members: (count: number) => string;
  date: (iso: string) => string;
  /** Posts without a caption: "Post" or "Reel". */
  post: (kind: 'post' | 'reel') => string;
  /** Posts: how long ago it was shared ("3 hours ago"). */
  ago: (iso: string) => string;
};

const enc = encodeURIComponent;

function remoteResult(
  type: RemoteSearchType,
  item: RemoteSearchItem,
  labels: RemoteLabels,
): SearchResult {
  const base = { id: `${type}-${item.id}`, section: type, label: item.title };
  const avatar = {
    initials: item.initials ?? '',
    tone: toneFor(item.id),
    photoUrl: item.photoUrl,
  };
  switch (type) {
    case 'people': {
      const relation =
        item.relation && item.relation !== 'none' ? labels.relation(item.relation) : null;
      const subtitle = [relation, item.subtitle].filter(Boolean).join(' · ');
      return {
        ...base,
        href: `/people/${enc(item.id)}` as Route,
        avatar,
        ...(subtitle ? { subtitle } : {}),
      };
    }
    case 'posts': {
      const kind = item.kind === 'reel' ? 'reel' : 'post';
      const subtitle = [item.subtitle, item.createdAt ? labels.ago(item.createdAt) : null]
        .filter(Boolean)
        .join(' · ');
      return {
        ...base,
        label: item.title || labels.post(kind),
        href: `${SHELL_ROUTES.feed}/posts/${enc(item.id)}` as Route,
        avatar: { ...avatar, tone: toneFor(item.authorId ?? item.id) },
        thumbnailUrl: item.thumbnailUrl ?? null,
        ...(subtitle ? { subtitle } : {}),
      };
    }
    case 'exams':
      return {
        ...base,
        href: `${SHELL_ROUTES.examDirectory}/${enc(item.id)}` as Route,
        icon: 'book',
        ...(item.subtitle ? { subtitle: item.subtitle } : {}),
      };
    case 'groups': {
      const members = item.memberCount === undefined ? null : labels.members(item.memberCount);
      const subtitle = [item.subtitle, members].filter(Boolean).join(' · ');
      return {
        ...base,
        href: `${SHELL_ROUTES.groups}/${enc(item.id)}` as Route,
        icon: 'groups',
        ...(subtitle ? { subtitle } : {}),
      };
    }
    case 'sessions': {
      const when = item.startsAt ? labels.date(item.startsAt) : null;
      const subtitle = [item.subtitle, when].filter(Boolean).join(' · ');
      return {
        ...base,
        href: `${SHELL_ROUTES.sessions}/${enc(item.id)}` as Route,
        icon: 'video',
        ...(subtitle ? { subtitle } : {}),
      };
    }
    case 'chats': {
      const kind = item.kind === 'group' ? 'group' : 'direct';
      return {
        ...base,
        href: `${SHELL_ROUTES.messages}/${enc(item.id)}` as Route,
        subtitle: labels.chat(kind),
        ...(kind === 'group' ? { icon: 'groups' as const } : { avatar }),
      };
    }
  }
}

/** Help centre search hits as rows (published articles, in the Help centre's order). */
export function toHelpResults(hits: readonly HelpSearchHit[]): SearchResult[] {
  return hits.map((hit) => ({
    id: `help-${hit.slug}`,
    section: 'help',
    label: hit.title,
    subtitle: hit.topic.title,
    href: helpArticleHref(hit.slug),
    icon: 'help',
  }));
}

/** The server's sections as rows, in section order. */
export function toSearchResults(
  sections: readonly RemoteSearchSection[],
  labels: RemoteLabels,
): SearchResult[] {
  return sections.flatMap((section) =>
    section.items.map((item) => remoteResult(section.type, item, labels)),
  );
}

/** One row per label in a section (the examples and the app's own actions can overlap). */
export function mergeResults(...lists: readonly (readonly SearchResult[])[]): SearchResult[] {
  const seen = new Set<string>();
  const merged = lists.flat().filter((result) => {
    const key = `${result.section}|${result.label.toLocaleLowerCase('en-GB')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return inSectionOrder(merged);
}

export function useRemoteLabels(): RemoteLabels {
  const t = useTranslations('Shell.Search.labels');
  const format = useFormatter();
  const timeZone = useTimeZone();
  return useMemo(
    () => ({
      relation: (relation) => t(`relation.${relation}`),
      chat: (kind) => t(`chat.${kind}`),
      members: (count) => t('members', { count }),
      date: (iso) => {
        const at = new Date(iso);
        // A numeric date format ("26/11") keeps the time beside it, as the worded one does.
        const day = numericDay(dayPartsAt(at, timeZone), { withYear: false });
        if (day) return `${day}, ${format.dateTime(at, { hour: 'numeric', minute: '2-digit' })}`;
        return format.dateTime(at, {
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        });
      },
      post: (kind) => t(`post.${kind}`),
      ago: (iso) => format.relativeTime(new Date(iso)),
    }),
    [t, format, timeZone],
  );
}

/**
 * - `idle`: nothing typed; `short`: under 2 characters;
 * - `loading`: waiting for the server's first answer (device results already show);
 * - `error`: the server couldn't answer (device results still show);
 * - `ready`: everything is in.
 */
export type SearchStatus = 'idle' | 'short' | 'loading' | 'error' | 'ready';

export type GlobalSearch = {
  status: SearchStatus;
  results: readonly SearchResult[];
  /** The query the results are for (trimmed). */
  query: string;
  /** Server sections with more to show (`cursor` for "Show more"). */
  cursors: Partial<Record<RemoteSearchType, string>>;
  isLive: boolean;
  retry: () => void;
};

/**
 * Global search for the pop-up and the Search page. With the API, people, Feed posts, exams,
 * groups, sessions and chats come from the server (asked 200ms after typing stops; an answer no
 * longer needed is cancelled; each search is kept for 30 seconds), and Help articles from the
 * Help centre's search, merged with the pages, Settings and actions found on the device.
 * Without the API the built-in examples and the fixed Help articles stand in for the server.
 */
export function useGlobalSearch(text: string, limit: number = PALETTE_LIMIT): GlobalSearch {
  const isLive = isSearchLive();
  const local = useLocalSearchItems({ withHelp: !isLive });
  const labels = useRemoteLabels();
  const query = text.trim().slice(0, SEARCH_MAX_LENGTH);
  const debounced = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const isShort = query.length < SEARCH_MIN_LENGTH;
  const asked = debounced.length >= SEARCH_MIN_LENGTH ? debounced : '';
  const remote = useQuery({
    queryKey: searchKeys.query(asked, limit),
    queryFn: ({ signal }) => loadSearchApi().search({ q: asked, limit }, signal),
    enabled: isLive && asked !== '' && !isShort,
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
    // A failed search offers Try again rather than retrying on its own.
    retry: false,
  });
  // Help articles come from the Help centre's search, published from the admin console. It
  // is public and kept apart, so a failure there only leaves the Help rows out.
  const help = useQuery({
    queryKey: searchKeys.help(asked, limit),
    queryFn: async () => (await loadHelpApi()).search(asked),
    enabled: isLive && asked !== '' && !isShort,
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const data: RemoteSearch | undefined = isShort ? undefined : remote.data;
  const helpHits = isShort ? undefined : help.data?.items;
  const results = useMemo(() => {
    if (isShort) return [];
    const onDevice = searchResults(query, isLive ? local : [...SAMPLE_SEARCH_RESULTS, ...local]);
    return mergeResults(
      data ? toSearchResults(data.sections, labels) : [],
      helpHits ? toHelpResults(helpHits.slice(0, limit)) : [],
      onDevice,
    );
  }, [isShort, query, isLive, local, data, helpHits, limit, labels]);
  const cursors = useMemo(
    () =>
      Object.fromEntries(
        (data?.sections ?? []).flatMap((section) =>
          section.nextCursor ? [[section.type, section.nextCursor]] : [],
        ),
      ) as Partial<Record<RemoteSearchType, string>>,
    [data],
  );
  return {
    status: statusOf({ query, isShort, isLive, hasData: data !== undefined, remote }),
    results,
    query,
    cursors,
    isLive,
    retry: () => {
      void remote.refetch();
      if (help.isError) void help.refetch();
    },
  };
}

function statusOf(state: {
  query: string;
  isShort: boolean;
  isLive: boolean;
  hasData: boolean;
  remote: { isError: boolean };
}): SearchStatus {
  if (state.query === '') return 'idle';
  if (state.isShort) return 'short';
  if (!state.isLive) return 'ready';
  if (state.remote.isError && !state.hasData) return 'error';
  return state.hasData ? 'ready' : 'loading';
}

/** "Show more" on the Search page: the next results of one server section. */
export function useSearchSectionMore(
  query: string,
  type: RemoteSearchType,
  cursor: string,
  enabled: boolean,
) {
  const labels = useRemoteLabels();
  const more = useInfiniteQuery({
    queryKey: searchKeys.more(query, type, cursor),
    queryFn: ({ pageParam, signal }) =>
      loadSearchApi().search(
        { q: query, types: [type], limit: PAGE_LIMIT, cursor: pageParam },
        signal,
      ),
    initialPageParam: cursor,
    getNextPageParam: (last) => last.sections[0]?.nextCursor ?? undefined,
    enabled,
    staleTime: STALE_MS,
  });
  const results = useMemo(
    () => (more.data?.pages ?? []).flatMap((page) => toSearchResults(page.sections, labels)),
    [more.data, labels],
  );
  return {
    results,
    hasMore: more.hasNextPage,
    isLoading: more.isFetching,
    isError: more.isError,
    loadMore: () => void (more.isError ? more.refetch() : more.fetchNextPage()),
  };
}
