import { cn } from '@/lib/utils';

/** Placeholder block shown while content loads. Decorative: announce loading elsewhere. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block animate-pulse rounded-md bg-subtle', className)} />;
}
