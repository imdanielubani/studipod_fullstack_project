'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import { isFeedLive } from '../api';
import { apiId, toPerson } from '../api/adapt';
import type { ApiPerson } from '../api/contract';
import {
  getStoriesApi,
  type ApiPersonStories,
  type ApiStory,
  type ApiStoryTrayEntry,
  type NewStoryInput,
  type StoryReport,
} from '../api/stories';
import { useFeedCache } from '../lib/feed-cache';
import { feedPerson } from '../lib/sample-feed';
import type { FeedPerson } from '../lib/types';

/**
 * Stories: the row at the top of the Feed, one person's stories for the viewer and their
 * profile ring, who saw your own, and adding, deleting and reporting them. From
 * studipod-backend, or the in-memory sample without an API (see api/stories).
 */

export const storyKeys = {
  all: ['feed', 'stories'] as const,
  tray: ['feed', 'stories', 'tray'] as const,
  people: ['feed', 'stories', 'person'] as const,
  person: (id: string) => ['feed', 'stories', 'person', id] as const,
  viewers: (id: string) => ['feed', 'stories', 'viewers', id] as const,
};

const STALE_MS = 30_000;

export type StoryTrayEntry = {
  person: FeedPerson;
  storyCount: number;
  hasUnseen: boolean;
  latestAt: string | null;
};

export type StoryTray = { mine: StoryTrayEntry; people: readonly StoryTrayEntry[] };

export type PersonStories = { person: FeedPerson; stories: readonly ApiStory[] };

/**
 * People as the screens show them. With the API they are remembered like any other loaded
 * person; the sample already knows its people in full, so they are read from it instead.
 */
function remember(people: readonly ApiPerson[]): FeedPerson[] {
  if (!isFeedLive()) return people.map((person) => feedPerson(person.id));
  const shown = people.map(toPerson);
  useFeedCache.getState().remember({ people: shown });
  return shown;
}

function toEntry(entry: ApiStoryTrayEntry): StoryTrayEntry {
  const [person] = remember([entry.person]);
  return {
    person: person!,
    storyCount: entry.storyCount,
    hasUnseen: entry.hasUnseen,
    latestAt: entry.latestAt,
  };
}

function toPersonStories(data: ApiPersonStories): PersonStories {
  const [person] = remember([data.person]);
  return { person: person!, stories: data.stories };
}

/** The row at the top of the Feed: yours first, then partners with stories. */
export function useStoryTray(enabled = true) {
  return useQuery({
    queryKey: storyKeys.tray,
    queryFn: async (): Promise<StoryTray> => {
      const data = await getStoriesApi().tray();
      return { mine: toEntry(data.mine), people: data.people.map(toEntry) };
    },
    enabled,
    staleTime: STALE_MS,
  });
}

/**
 * One person's live stories (`me` for yours), oldest first. Only partners and you can see
 * them, so the profile asks only then.
 */
export function usePersonStories(personId: string, enabled = true) {
  return useQuery({
    queryKey: storyKeys.person(personId),
    queryFn: async () => toPersonStories(await getStoriesApi().personStories(apiId(personId))),
    enabled: enabled && personId !== '',
    staleTime: STALE_MS,
    retry: false,
  });
}

/** The ring on a profile photo: shown when they have stories, brighter while some are new. */
export function useStoryRing(personId: string, relationship: FeedPerson['relationship']) {
  const canSee = relationship === 'you' || relationship === 'partner';
  const query = usePersonStories(personId, canSee);
  const stories = canSee ? (query.data?.stories ?? []) : [];
  return {
    hasStories: stories.length > 0,
    hasUnseen: stories.some((story) => !story.isSeen),
  };
}

function markSeenInCache(client: QueryClient, personId: string, storyId: string): void {
  client.setQueryData<PersonStories>(storyKeys.person(personId), (data) =>
    data
      ? {
          ...data,
          stories: data.stories.map((story) =>
            story.id === storyId ? { ...story, isSeen: true } : story,
          ),
        }
      : data,
  );
}

/** Marks a story as seen at once; the server learns it in the background. */
export function useMarkStoryViewed() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ storyId }: { personId: string; storyId: string }) =>
      getStoriesApi().markViewed(storyId),
    onMutate: ({ personId, storyId }) => markSeenInCache(client, personId, storyId),
  });
}

/** Refreshes the row and rings, after the viewer closes or a story is added or deleted. */
export function refreshStories(client: QueryClient): Promise<void> {
  return client.invalidateQueries({ queryKey: storyKeys.all });
}

export function useCreateStory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewStoryInput) => getStoriesApi().create(input),
    onSuccess: () => refreshStories(client),
  });
}

export function useDeleteStory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ storyId }: { personId: string; storyId: string }) =>
      getStoriesApi().remove(storyId),
    onSuccess: (_data, { personId, storyId }) => {
      client.setQueryData<PersonStories>(storyKeys.person(personId), (data) =>
        data ? { ...data, stories: data.stories.filter((story) => story.id !== storyId) } : data,
      );
      void client.invalidateQueries({ queryKey: storyKeys.tray });
    },
  });
}

export function useReportStory() {
  return useMutation({
    mutationFn: ({ storyId, report }: { storyId: string; report: StoryReport }) =>
      getStoriesApi().report(storyId, report),
  });
}

/** Who opened your story, newest first, a page at a time. */
export function useStoryViewers(storyId: string | null) {
  return useInfiniteQuery({
    queryKey: storyKeys.viewers(storyId ?? ''),
    queryFn: async ({ pageParam }) => {
      const page = await getStoriesApi().viewers(storyId!, pageParam);
      const people = remember(page.items.map((item) => item.person));
      return {
        items: page.items.map((item, index) => ({
          person: people[index]!,
          viewedAt: item.viewedAt,
        })),
        total: page.total,
        nextCursor: page.nextCursor,
      };
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: storyId !== null,
  });
}
