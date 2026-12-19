import type { ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type StoryRingProps = {
  /** Brand blue while some are new, grey once all are seen; none without stories. */
  state: 'unseen' | 'seen' | 'none';
  className?: string;
  children: ReactNode;
};

/**
 * The ring round a profile photo that has stories: a brand gradient while some are new, grey
 * once every one is seen. A thin gap of the page colour keeps the photo apart from the ring.
 */
export function StoryRing({ state, className, children }: StoryRingProps) {
  return (
    <span
      data-story-ring={state}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full p-[2.5px] transition-[background-color] duration-200 ease-out',
        state === 'unseen' && 'bg-linear-to-tr from-[#1d4ed8] via-[#2563eb] to-[#38bdf8]',
        state === 'seen' && 'bg-[#cbd5e1]',
        state === 'none' && 'bg-transparent',
        className,
      )}
    >
      <span className="grid place-items-center rounded-full bg-surface p-[2px]">{children}</span>
    </span>
  );
}
