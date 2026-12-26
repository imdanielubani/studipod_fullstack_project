import { useFeedStore } from '@/features/feed/lib/feed-store';
import { feedPerson, findFeedPerson, ME_ID } from '@/features/feed/lib/feed-people';
import { FEED_PHOTOS } from '../../fixtures/feed/sample-feed';
import type { ApiPerson, ApiUpload } from '@/features/feed/api/contract';
import { createMockStoriesApi, type MockStory } from './mock-stories-api';
import { STORY_RULES, type StoriesApi } from '@/features/feed/api/stories-contract';

/**
 * Stories on the sample (development and tests without an API): the in-memory stories API
 * with a few stories from your sample study partners. Files you add stay on this device.
 */

const MINUTE = 60_000;

function apiPerson(id: string): ApiPerson | undefined {
  const person = findFeedPerson(id);
  if (!person) return undefined;
  return {
    id,
    fullName: person.name,
    initials: person.initials,
    avatarUrl: person.photoUrl ?? null,
    profession: person.profession,
    exam: person.exam,
    relationship: id === ME_ID ? 'you' : person.relationship === 'partner' ? 'partner' : 'none',
  };
}

function sampleStory(
  id: string,
  ownerId: string,
  url: string,
  minutesAgo: number,
  text: string,
  viewedBy: readonly string[] = [],
): MockStory {
  const postedAt = Date.now() - minutesAgo * MINUTE;
  return {
    id,
    ownerId,
    kind: 'photo',
    url,
    posterUrl: null,
    width: 1080,
    height: 1920,
    durationSeconds: null,
    text,
    postedAt: new Date(postedAt).toISOString(),
    expiresAt: new Date(postedAt + STORY_RULES.lifetimeMs).toISOString(),
    viewedBy,
  };
}

/** The sample's stories, made fresh so they are always inside their 24 hours. */
export function sampleStories(): MockStory[] {
  return [
    sampleStory(
      'story-chidi-1',
      'chidi-okafor',
      FEED_PHOTOS.ultrasound,
      95,
      'Physics notes for tonight',
    ),
    sampleStory('story-chidi-2', 'chidi-okafor', FEED_PHOTOS.heart, 40, ''),
    sampleStory('story-sarah-1', 'sarah-kelly', FEED_PHOTOS.studyTable, 180, 'Library until six', [
      ME_ID,
    ]),
    sampleStory('story-rahul-1', 'rahul-patel', FEED_PHOTOS.oralPractice, 300, 'Mock oral done'),
  ];
}

const localUploads = new Map<string, ApiUpload>();
let localUploadCount = 0;

/** A file added on the sample: kept on this device, ready for `create` like an upload id. */
export function addSampleUpload(upload: Omit<ApiUpload, 'id'>): ApiUpload {
  localUploadCount += 1;
  const saved = { ...upload, id: `sample-upload-${localUploadCount}` };
  localUploads.set(saved.id, saved);
  return saved;
}

export function createSampleStoriesApi(
  stories: readonly MockStory[] = sampleStories(),
): StoriesApi {
  return createMockStoriesApi({
    meId: ME_ID,
    person: apiPerson,
    isPartner: (id) => feedPerson(id).relationship === 'partner',
    isBlocked: (id) => !!useFeedStore.getState().blocked[id],
    isMuted: (id) => !!useFeedStore.getState().muted[id],
    upload: (id) => localUploads.get(id),
    stories,
  });
}
