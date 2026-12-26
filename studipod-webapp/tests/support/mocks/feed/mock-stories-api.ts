import { ApiError } from '@/lib/api/api-error';

import type { ApiPerson, ApiUpload } from '@/features/feed/api/contract';
import {
  STORY_ERROR_CODES as CODES,
  STORY_RULES as RULES,
  type ApiStory,
  type ApiStoryTrayEntry,
  type StoriesApi,
} from '@/features/feed/api/stories-contract';

/**
 * Stories in memory with the backend's rules (development and tests without an API): only
 * study partners and the owner see them, never across a block, each lasts 24 hours, videos
 * run up to 60 seconds, and views and reports count once per person.
 */

export type MockStory = Omit<ApiStory, 'isSeen' | 'isMine' | 'viewerCount'> & {
  viewedBy?: readonly string[];
};

export type MockStoriesOptions = {
  meId: string;
  /** Everyone the mock can show, the candidate included. */
  person: (id: string) => ApiPerson | undefined;
  /** Whether this person and the candidate are study partners. */
  isPartner: (id: string) => boolean;
  /** Blocked either way. */
  isBlocked?: (id: string) => boolean;
  /** Muted (still visible on their profile, left out of the row). */
  isMuted?: (id: string) => boolean;
  /** Uploads the candidate sent, by id. */
  upload?: (id: string) => ApiUpload | undefined;
  stories?: readonly MockStory[];
  now?: () => number;
};

type Stored = MockStory & { viewers: Map<string, string> };

const fail = (status: number, code: string, message: string) =>
  Promise.reject(new ApiError({ status, code, message }));

export function createMockStoriesApi(options: MockStoriesOptions): StoriesApi & {
  reports: () => readonly { storyId: string; reason: string }[];
} {
  const now = options.now ?? (() => Date.now());
  const isBlocked = options.isBlocked ?? (() => false);
  const isMuted = options.isMuted ?? (() => false);
  const stories: Stored[] = (options.stories ?? []).map((story) => ({
    ...story,
    viewers: new Map((story.viewedBy ?? []).map((id) => [id, story.postedAt])),
  }));
  const reports = new Map<string, { storyId: string; reason: string }>();
  let nextId = 1;

  const canSee = (ownerId: string) =>
    ownerId === options.meId || (options.isPartner(ownerId) && !isBlocked(ownerId));
  const isActive = (story: Stored) => Date.parse(story.expiresAt) > now();
  const activeOf = (ownerId: string) =>
    stories
      .filter((story) => story.ownerId === ownerId && isActive(story))
      .sort((a, b) => Date.parse(a.postedAt) - Date.parse(b.postedAt));

  const view = (story: Stored): ApiStory => {
    const isMine = story.ownerId === options.meId;
    const { viewers, viewedBy: _viewedBy, ...rest } = story;
    return {
      ...rest,
      isMine,
      isSeen: isMine || viewers.has(options.meId),
      viewerCount: isMine ? [...viewers.keys()].filter((id) => !isBlocked(id)).length : null,
    };
  };

  const entry = (person: ApiPerson): ApiStoryTrayEntry => {
    const own = activeOf(person.id === options.meId ? options.meId : person.id).map(view);
    return {
      person,
      storyCount: own.length,
      hasUnseen: own.some((story) => !story.isSeen),
      latestAt: own.at(-1)?.postedAt ?? null,
    };
  };

  const visibleStory = (id: string) => {
    const story = stories.find((entry) => entry.id === id);
    return story && isActive(story) && canSee(story.ownerId) ? story : undefined;
  };

  const notFound = () => fail(404, CODES.notFound, 'This story is gone.');

  return {
    reports: () => [...reports.values()],
    tray: async () => {
      const me = options.person(options.meId)!;
      const owners = new Set(
        stories
          .filter((story) => isActive(story) && story.ownerId !== options.meId)
          .map((story) => story.ownerId)
          .filter((id) => canSee(id) && !isMuted(id)),
      );
      const people = [...owners]
        .map((id) => options.person(id))
        .filter((person): person is ApiPerson => !!person)
        .map(entry)
        .sort(
          (a, b) =>
            Number(b.hasUnseen) - Number(a.hasUnseen) ||
            Date.parse(b.latestAt ?? '') - Date.parse(a.latestAt ?? '') ||
            a.person.id.localeCompare(b.person.id),
        );
      return { mine: entry(me), people };
    },
    personStories: async (personId) => {
      const person = options.person(personId);
      if (!person || !canSee(personId)) return notFound();
      return { person, stories: activeOf(personId).map(view) };
    },
    create: async ({ uploadId, text }) => {
      const upload = options.upload?.(uploadId);
      if (!upload) return fail(404, CODES.uploadNotFound, 'Send the file again.');
      if (upload.kind === 'video' && (upload.durationSeconds ?? 0) > RULES.videoMaxSeconds) {
        return fail(400, CODES.videoTooLong, 'Videos in a story can be up to 60 seconds.');
      }
      const postedAt = new Date(now()).toISOString();
      const story: Stored = {
        id: `story-local-${nextId++}`,
        ownerId: options.meId,
        kind: upload.kind,
        url: upload.url,
        posterUrl: upload.posterUrl,
        width: upload.width,
        height: upload.height,
        durationSeconds: upload.durationSeconds,
        text: (text ?? '').trim().slice(0, RULES.textMax),
        postedAt,
        expiresAt: new Date(now() + RULES.lifetimeMs).toISOString(),
        viewers: new Map(),
      };
      stories.push(story);
      return view(story);
    },
    remove: async (id) => {
      const index = stories.findIndex((story) => story.id === id);
      const story = stories[index];
      if (!story || story.ownerId !== options.meId) return notFound();
      stories.splice(index, 1);
    },
    markViewed: async (id) => {
      const story = visibleStory(id);
      if (!story) return notFound();
      if (story.ownerId !== options.meId && !story.viewers.has(options.meId)) {
        story.viewers.set(options.meId, new Date(now()).toISOString());
      }
    },
    viewers: async (id) => {
      const story = visibleStory(id);
      if (!story || story.ownerId !== options.meId) return notFound();
      const items = [...story.viewers.entries()]
        .filter(([personId]) => !isBlocked(personId))
        .map(([personId, viewedAt]) => ({ person: options.person(personId), viewedAt }))
        .filter((item): item is { person: ApiPerson; viewedAt: string } => !!item.person)
        .sort((a, b) => Date.parse(b.viewedAt) - Date.parse(a.viewedAt));
      return { items, total: items.length, nextCursor: null };
    },
    report: async (id, { reason }) => {
      const story = visibleStory(id);
      if (!story) return notFound();
      if (story.ownerId === options.meId) {
        return fail(403, CODES.notAllowed, 'You can’t report your own story.');
      }
      if (!reports.has(id)) reports.set(id, { storyId: id, reason });
    },
  };
}
