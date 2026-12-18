import { cn } from '@/lib/utilities/cn';

/**
 * An indeterminate bar for "Finishing": the file is sent and the server is checking and
 * saving it, so there is no percentage to show. A short segment slides across; with reduced
 * motion it stays still.
 */
export function FinishingBar({
  label,
  trackClassName,
  fillClassName,
}: {
  label: string;
  trackClassName: string;
  fillClassName: string;
}) {
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuetext={label}
      className={cn('relative block h-1 w-full overflow-hidden rounded-full', trackClassName)}
    >
      <span
        className={cn(
          'absolute inset-y-0 left-0 w-2/5 animate-indeterminate rounded-full motion-reduce:w-3/5 motion-reduce:animate-none',
          fillClassName,
        )}
      />
    </span>
  );
}
