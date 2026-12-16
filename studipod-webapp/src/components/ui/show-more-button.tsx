import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

type ShowMoreButtonProps = {
  /** Everything shows: the button offers to show fewer. */
  isShowingAll: boolean;
  /** "Show 8 more" */
  moreLabel: string;
  /** "Show fewer" */
  fewerLabel: string;
  onClick: () => void;
  /** The id of the list it grows or shrinks. */
  controls?: string;
  className?: string;
};

/**
 * Grows a long list a page at a time, then shrinks it back (see paged-list.ts): a brand text
 * button with a chevron that turns over. It stays in place, so focus stays on it.
 */
export function ShowMoreButton({
  isShowingAll,
  moreLabel,
  fewerLabel,
  onClick,
  controls,
  className,
}: ShowMoreButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-controls={controls}
      className={cn(
        'inline-flex min-h-11 cursor-pointer items-center gap-1 self-start rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none md:min-h-0',
        className,
      )}
    >
      {isShowingAll ? fewerLabel : moreLabel}
      <ShellIcon
        name="chev"
        size={16}
        className={cn(
          'shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none',
          isShowingAll && 'rotate-180',
        )}
      />
    </button>
  );
}
