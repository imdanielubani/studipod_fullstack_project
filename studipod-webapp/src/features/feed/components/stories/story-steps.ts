import type { ApiStory } from '../../api/stories';

/**
 * Where the story viewer goes next. Stories play oldest first within a person; after their
 * last one the next person's start, and after the last person the viewer closes.
 */

export type StoryPosition = { person: number; story: number };

export type StoryStep =
  | { kind: 'story'; story: number }
  /** Another person: their first unseen story going forward, their first going back. */
  | { kind: 'person'; person: number }
  | { kind: 'close' }
  /** Already at the very first story: it starts again. */
  | { kind: 'restart' };

/** A person's first story you haven't seen, or their first when you've seen them all. */
export function firstUnseenIndex(stories: readonly Pick<ApiStory, 'isSeen'>[]): number {
  const index = stories.findIndex((story) => !story.isSeen);
  return index < 0 ? 0 : index;
}

export function nextStep(at: StoryPosition, storyCount: number, personCount: number): StoryStep {
  if (at.story + 1 < storyCount) return { kind: 'story', story: at.story + 1 };
  if (at.person + 1 < personCount) return { kind: 'person', person: at.person + 1 };
  return { kind: 'close' };
}

export function previousStep(at: StoryPosition): StoryStep {
  if (at.story > 0) return { kind: 'story', story: at.story - 1 };
  if (at.person > 0) return { kind: 'person', person: at.person - 1 };
  return { kind: 'restart' };
}

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** Time before a story goes: whole hours from an hour up, else minutes (at least one). */
export function storyTimeLeft(
  expiresAt: string,
  now: number,
): { unit: 'hours' | 'minutes'; count: number } {
  const left = Math.max(0, Date.parse(expiresAt) - now);
  if (left >= HOUR) return { unit: 'hours', count: Math.floor(left / HOUR) };
  return { unit: 'minutes', count: Math.max(1, Math.ceil(left / MINUTE)) };
}
