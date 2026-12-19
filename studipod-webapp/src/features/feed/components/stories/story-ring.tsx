import type { ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

/**
 * New stories: a two-colour ring, brand blue rising into the rose accent, like the classic story
 * ring. Seen ones: plain grey.
 */
export const STORY_RING_UNSEEN = 'bg-linear-to-tr from-brand-primary to-brand-accent';
export const STORY_RING_SEEN = 'bg-[#cbd5e1]';

/**
 * The thin gap between a new ring and the photo glows softly with the ring's own colours: blue
 * light from the lower left, rose from the upper right (two inset shadows, under the photo).
 */
export const STORY_RING_GLOW =
  'shadow-[inset_1.5px_-1.5px_4px_rgb(37_99_235/0.55),inset_-1.5px_1.5px_4px_rgb(251_113_133/0.6)]';
/** The same glow on a child that draws its own gap round the photo (the profile headers). */
export const STORY_RING_GLOW_CHILD =
  '[&>*]:shadow-[inset_1.5px_-1.5px_4px_rgb(37_99_235/0.55),inset_-1.5px_1.5px_4px_rgb(251_113_133/0.6)]';

type StoryRingProps = {
  /** Blue and rose while some are new, grey once all are seen; none without stories. */
  state: 'unseen' | 'seen' | 'none';
  className?: string;
  children: ReactNode;
};

/**
 * The ring round a profile photo that has stories: blue and rose while some are new, grey once
 * every one is seen. A thin gap of the page colour keeps the photo apart from the ring, and
 * glows with the ring's colours while it is new.
 */
export function StoryRing({ state, className, children }: StoryRingProps) {
  return (
    <span
      data-story-ring={state}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full p-[2.5px] transition-[background-color] duration-200 ease-out',
        state === 'unseen' && STORY_RING_UNSEEN,
        state === 'seen' && STORY_RING_SEEN,
        state === 'none' && 'bg-transparent',
        className,
      )}
    >
      <span
        data-story-glow={state === 'unseen' || undefined}
        className={cn(
          'grid place-items-center rounded-full bg-surface p-[2px]',
          state === 'unseen' && STORY_RING_GLOW,
        )}
      >
        {children}
      </span>
    </span>
  );
}
