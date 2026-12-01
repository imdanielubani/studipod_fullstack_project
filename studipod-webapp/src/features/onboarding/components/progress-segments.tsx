import { cn } from '@/lib/utilities/cn';

import { STEP_COUNT } from '../lib/steps';

type ProgressSegmentsProps = {
  /** 1-based current step; segments 1…current are filled. */
  current: number;
  /** `light`: on the white column (blue / grey). `band`: on the brand band (white / translucent). */
  tone: 'light' | 'band';
  /** Height and corner radius of the segments, e.g. `h-1 *:rounded-[2px]`. */
  className?: string;
};

/**
 * The eight-segment step bar ("Step 3 of 8"). Decorative: the "Step X of 8" text beside it
 * carries the meaning. Each segment fills from the left when its step is reached.
 */
export function ProgressSegments({ current, tone, className }: ProgressSegmentsProps) {
  return (
    <div aria-hidden className={cn('flex flex-1 gap-1', className)}>
      {Array.from({ length: STEP_COUNT }, (_, index) => {
        const isFilled = index < current;
        return (
          <span
            key={index}
            className={cn(
              'relative h-full flex-1 overflow-hidden',
              tone === 'light' ? 'bg-line' : 'bg-white/18',
            )}
          >
            <span
              className={cn(
                'absolute inset-0 origin-left transition-transform duration-300 ease-out',
                tone === 'light' ? 'bg-action-primary' : 'bg-surface',
                isFilled ? 'scale-x-100' : 'scale-x-0',
              )}
            />
          </span>
        );
      })}
    </div>
  );
}
