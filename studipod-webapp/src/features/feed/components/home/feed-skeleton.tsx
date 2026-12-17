import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

/**
 * A placeholder with a soft light band crossing it every 1.6s (design motion notes, "Loading
 * skeletons"). With reduced motion the band stays out of sight and it rests at a light grey.
 */
export function ShimmerBone({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative block overflow-hidden rounded-md bg-subtle',
        'after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer',
        'after:bg-linear-to-r after:from-transparent after:via-white/70 after:to-transparent',
        className,
      )}
    />
  );
}

const CARD = 'border-y border-line bg-surface md:rounded-2xl md:border';

function ReelsSkeleton() {
  return (
    <div className={cn(CARD, 'flex flex-col gap-3 p-4 max-md:border-t-0')}>
      <ShimmerBone className="h-3.5 w-[150px]" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 7 }, (_, index) => (
          <div key={index} className="flex shrink-0 flex-col items-center gap-2.5">
            <ShimmerBone className="size-[60px] rounded-full md:size-[50px]" />
            <ShimmerBone className="h-2 w-[52px] md:w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}

function PostSkeleton() {
  return (
    <div className={cn(CARD, 'flex flex-col gap-3 p-4')}>
      <div className="flex items-center gap-3">
        <ShimmerBone className="size-10 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <ShimmerBone className="h-3 w-[132px]" />
          <ShimmerBone className="h-2.5 w-[200px] max-w-full" />
        </div>
      </div>
      <ShimmerBone className="h-3 w-full" />
      <ShimmerBone className="h-3 w-3/5" />
      <ShimmerBone className="aspect-[4/3] w-full rounded-xl" />
    </div>
  );
}

/**
 * Loading (design "Feed / Loading"): the reels row as circles, then two posts. The suggestions
 * beside it on desktop load on their own.
 */
export function FeedSkeleton() {
  const t = useTranslations('Feed.States');
  return (
    <div role="status" aria-busy="true" className="flex animate-fade-in flex-col gap-2 md:gap-5">
      <span className="sr-only">{t('loading')}</span>
      <ReelsSkeleton />
      <PostSkeleton />
      <div className="max-md:hidden">
        <PostSkeleton />
      </div>
    </div>
  );
}
