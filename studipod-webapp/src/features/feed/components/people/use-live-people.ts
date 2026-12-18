'use client';

import { useEffect, useMemo } from 'react';

import type { CandidateCard } from '@/features/matching/api';
import { useDiscover } from '@/features/matching/hooks/use-partners';
import { defaultFilters, discoverQuery } from '@/features/matching/lib/discover-filters';
import { useDebouncedValue } from '@/features/onboarding/components/profession/use-debounced-value';

import { screenId, toneFor } from '../../api/adapt';
import { useFeedCache } from '../../lib/feed-cache';
import { useFeedStore } from '../../lib/feed-store';
import type { FeedPerson, FeedPost, Relationship } from '../../lib/types';
import type { Suggestions } from './people-logic';

/**
 * Suggestions and people search with the API: Find partners' Discover (the same people Home
 * recommends), shown as Feed people. Follow sends a study partner request.
 */

/** How many suggestions are asked for, and how many people a search shows. */
export const SUGGESTIONS_FETCHED = 24;
export const SEARCH_FETCHED = 20;

const RELATIONSHIPS: Readonly<Record<CandidateCard['relation'], Relationship>> = {
  none: 'none',
  requested: 'requested',
  // They asked you: you answer in Requests, so Follow isn't offered as a new request.
  received: 'requested',
  connected: 'partner',
};

/** A Discover card as a Feed person (no counts: those come with their profile). */
export function cardToPerson(card: CandidateCard): FeedPerson {
  return {
    id: screenId(card.id),
    name: card.name,
    initials: card.initials,
    tone: toneFor(card.id),
    profession: card.profession,
    exam: card.theirExamName || card.examName,
    bio: '',
    location: card.city,
    ...(card.countryLabel && card.countryLabel !== 'United Kingdom'
      ? { country: card.countryLabel }
      : {}),
    joined: card.joinedAt.slice(0, 10),
    relationship: RELATIONSHIPS[card.relation],
    postCount: 0,
    followerCount: 0,
    followingCount: 0,
    ...(card.reasons[0] ? { reason: card.reasons[0].text } : {}),
    photoUrl: card.photoUrl,
  };
}

/** Remembers the people (so their profile opens at once) and who you already asked. */
function useRememberPeople(people: readonly FeedPerson[]) {
  useEffect(() => {
    if (people.length === 0) return;
    useFeedCache.getState().remember({ people: [...people] });
    useFeedStore.getState().learn({
      requested: Object.fromEntries(
        people.map((person) => [person.id, person.relationship === 'requested']),
      ),
    });
  }, [people]);
}

export type LiveSuggestions = {
  suggestions: Suggestions;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
};

/**
 * Suggested for you: Discover's recommended people, never partners or anyone blocked. The
 * API can't tell which come from your partners' circles, so they all show under Everyone.
 */
export function useLiveSuggestions(enabled: boolean): LiveSuggestions {
  const blocked = useFeedStore((state) => state.blocked);
  const query = enabled
    ? { ...discoverQuery(defaultFilters(), '', 'best', SUGGESTIONS_FETCHED), recommended: true }
    : null;
  const discover = useDiscover(query);
  const people = useMemo(
    () =>
      (discover.data?.pages.flatMap((page) => page.items) ?? [])
        .filter((card) => card.relation !== 'connected')
        .map(cardToPerson),
    [discover.data],
  );
  useRememberPeople(people);
  const everyone = useMemo(() => people.filter((person) => !blocked[person.id]), [people, blocked]);
  return {
    suggestions: { partners: [], everyone },
    isLoading: enabled && discover.isPending,
    isError: discover.isError && !discover.data,
    retry: () => void discover.refetch(),
  };
}

/** Typing pauses this long before people are looked up. */
const SEARCH_DELAY_MS = 250;

export type LivePeopleSearch = {
  people: readonly FeedPerson[];
  /** Posts already loaded in this visit that match (the API has no post search). */
  posts: readonly FeedPost[];
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
};

/** People whose name or details match what you typed (Discover's search). */
export function useLivePeopleSearch(text: string, enabled: boolean): LivePeopleSearch {
  const blocked = useFeedStore((state) => state.blocked);
  const hidden = useFeedStore((state) => state.hidden);
  const deleted = useFeedStore((state) => state.deleted);
  const cachedPosts = useFeedCache((state) => state.posts);
  const cachedPeople = useFeedCache((state) => state.people);
  const q = useDebouncedValue(text.trim(), SEARCH_DELAY_MS);
  const query = enabled && q ? discoverQuery(defaultFilters(), q, 'best', SEARCH_FETCHED) : null;
  const discover = useDiscover(query);
  const found = useMemo(
    () => (discover.data?.pages.flatMap((page) => page.items) ?? []).map(cardToPerson),
    [discover.data],
  );
  useRememberPeople(found);
  const people = useMemo(
    () => (q ? found.filter((person) => !blocked[person.id]) : []),
    [found, blocked, q],
  );
  const posts = useMemo(() => {
    const needle = text.trim().toLowerCase();
    if (!enabled || !needle) return [];
    return Object.values(cachedPosts).filter((post) => {
      if (blocked[post.authorId] || hidden[post.id] || deleted[post.id]) return false;
      const author = cachedPeople[post.authorId];
      return [post.caption, author?.name ?? '', author?.exam ?? ''].some((field) =>
        field.toLowerCase().includes(needle),
      );
    });
  }, [enabled, text, cachedPosts, cachedPeople, blocked, hidden, deleted]);
  return {
    people,
    posts,
    isLoading: query !== null && discover.isFetching && !discover.isFetchingNextPage,
    isError: discover.isError,
    retry: () => void discover.refetch(),
  };
}
