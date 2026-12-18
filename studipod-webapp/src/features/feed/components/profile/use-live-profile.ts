'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { newSessionHref } from '@/features/app-shell/lib/navigation';
import { loadPartnersApi, type CandidateProfile } from '@/features/matching/api';
import { isApiError } from '@/lib/api/api-error';

import { apiId } from '../../api/adapt';
import { usePersonPostsQuery, useProfileQuery, useSavedQuery } from '../../hooks/use-feed-queries';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import { ME_ID } from '../../lib/sample-feed';
import type { FeedPerson, FeedPost } from '../../lib/types';
import type { AboutContent, AboutRow } from './profile-about';
import { firstNameOf, type ExamSitting } from './profile-data';
import type { GridItem } from './profile-grid';
import type { ProfileStatus } from './use-profile-status';
import { monthYear } from './use-person-about';

/**
 * Profiles with the API (features/feed/api): the header from /feed/people/:id, the grid from
 * /feed/people/:id/posts and the About tab from Find partners' profile. The sample versions
 * stay in profile-data.ts for development and tests without the API.
 */

export type LiveProfile = {
  status: ProfileStatus | 'notFound';
  /** The person as the Feed knows them now (counts from the profile). */
  person: FeedPerson | undefined;
  hasNewReel: boolean;
  followedBy: readonly string[];
  /** People you know who follow them beyond those named. */
  othersYouKnow: number;
  retry: () => void;
};

const isNotFound = (error: unknown) => isApiError(error) && error.status === 404;

export function useLiveProfile(personId: string, enabled: boolean): LiveProfile {
  const query = useProfileQuery(personId, enabled);
  const person = useFeedCache((state) => state.people[personId]);
  const followedBy = useMemo(
    () => (query.data?.followedBy ?? []).map((entry) => entry.id),
    [query.data],
  );
  const status: LiveProfile['status'] = query.isError
    ? isNotFound(query.error)
      ? 'notFound'
      : 'error'
    : query.isPending
      ? 'loading'
      : 'ready';
  return {
    status,
    person: query.data ? (person ?? query.data.person) : undefined,
    hasNewReel: query.data?.hasUnseenReel ?? false,
    followedBy,
    othersYouKnow: Math.max(0, (query.data?.followedByCount ?? 0) - followedBy.length),
    retry: () => void query.refetch(),
  };
}

export type LivePosts = {
  posts: readonly FeedPost[];
  isLoading: boolean;
  isError: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
};

/** A profile's grid: every post and reel they can be seen with, newest first, deleted ones out. */
export function useLivePersonPosts(personId: string, enabled: boolean): LivePosts {
  const query = usePersonPostsQuery(personId, enabled);
  const deleted = useFeedStore((state) => state.deleted);
  const myPosts = useFeedStore((state) => state.myPosts);
  const cached = useFeedCache((state) => state.posts);
  const posts = useMemo(() => {
    const loaded = query.data?.pages.flatMap((page) => page.posts) ?? [];
    // Your own: posts shared or edited during this visit come first, as the store has them.
    const own = personId === ME_ID ? myPosts : [];
    const seen = new Set<string>();
    return [...own, ...loaded]
      .map((post) => cached[post.id] ?? post)
      .filter((post) => {
        if (seen.has(post.id) || deleted[post.id]) return false;
        seen.add(post.id);
        return true;
      });
  }, [query.data, personId, myPosts, cached, deleted]);
  return {
    posts,
    isLoading: enabled && query.isPending,
    isError: query.isError,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
    retry: () => void query.refetch(),
  };
}

export type LiveSaved = Omit<LivePosts, 'posts'> & { items: readonly GridItem[] };

/** Saved: what you saved, newest save first; unsaving takes it off straight away. */
export function useLiveSaved(enabled: boolean): LiveSaved {
  const query = useSavedQuery(enabled);
  const saved = useFeedStore((state) => state.saved);
  const items = useMemo(
    () =>
      (query.data?.pages.flatMap((page) => page.posts) ?? [])
        .filter((post) => saved[post.id])
        .map((post): GridItem => ({ kind: 'post', post })),
    [query.data, saved],
  );
  return {
    items,
    isLoading: enabled && query.isPending,
    isError: query.isError,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
    retry: () => void query.refetch(),
  };
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** "Sep 2027" as the red date tile: SEP over 2027, with "September 2027" beside it. */
function sittingOf(date: string): ExamSitting {
  const [month = '', year = ''] = date.split(' ');
  const index = MONTHS.indexOf(month.slice(0, 3).toUpperCase());
  const long =
    index === -1
      ? date
      : new Intl.DateTimeFormat('en-GB', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(Date.UTC(Number(year) || 2000, index, 1)));
  return { month: month.slice(0, 3).toUpperCase(), day: year, date: long };
}

/** Someone else's About tab from their Find partners profile. */
export function useLiveAbout(person: FeedPerson, enabled: boolean) {
  const t = useTranslations('Feed.PersonProfile.about');
  const query = useQuery({
    queryKey: ['partners', 'profile', apiId(person.id)] as const,
    queryFn: async () => (await loadPartnersApi()).profile(apiId(person.id)),
    enabled,
    staleTime: 30_000,
    retry: 1,
  });
  const profile: CandidateProfile | undefined = query.data;
  const content = useMemo((): AboutContent | null => {
    if (!profile) return null;
    const place = [profile.city, profile.countryLabel].filter(Boolean).join(', ');
    const rows: AboutRow[] = [
      { id: 'profession', label: t('profession'), value: profile.profession },
      { id: 'education', label: t('education'), value: profile.educationLevel ?? '' },
      { id: 'language', label: t('language'), value: profile.languages.join(', ') },
      { id: 'location', label: t('location'), value: place },
      { id: 'joined', label: t('joined'), value: monthYear(profile.memberSince.slice(0, 10)) },
    ];
    if (!profile.exam.date)
      rows.unshift({ id: 'exam', label: t('exam'), value: profile.exam.name });
    const firstName = firstNameOf(person);
    return {
      exam: profile.exam.date
        ? { name: profile.exam.name, sitting: sittingOf(profile.exam.date) }
        : null,
      subjects: profile.subjects,
      weakAreas: profile.weakAreas,
      details: rows.filter((row) => row.value),
      relation:
        person.relationship === 'partner' && profile.connectedSince
          ? {
              title: t('youAnd', { firstName }),
              rows: [
                {
                  icon: 'users',
                  line: t('partnersSince', {
                    date: monthYear(profile.connectedSince.slice(0, 10)),
                  }),
                },
              ],
              scheduleHref: newSessionHref(apiId(person.id)),
            }
          : undefined,
    };
  }, [profile, person, t]);
  // Someone Find partners doesn't show you (another exam): what the Feed knows about them.
  const isOutOfReach =
    isApiError(query.error) && (query.error.status === 404 || query.error.status === 403);
  const basic = useMemo(
    (): AboutContent => ({
      exam: null,
      subjects: [],
      weakAreas: [],
      details: [
        { id: 'profession', label: t('profession'), value: person.profession },
        { id: 'exam', label: t('exam'), value: person.exam },
      ].filter((row) => row.value),
    }),
    [person, t],
  );
  return {
    content: content ?? (isOutOfReach ? basic : null),
    isLoading: enabled && query.isPending,
    isError: query.isError && !isOutOfReach,
    retry: () => void query.refetch(),
  };
}
