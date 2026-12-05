import { cn } from '@/lib/utilities/cn';

type RadioDotProps = {
  checked: boolean;
  /** Size classes; tiles and popup rows use 18px, phone popup rows 20px. */
  className?: string;
};

/**
 * The radio drawn on country tiles and picker rows: a ring that fills to a brand dot when
 * chosen. Purely visual; the row holds a real radio input. The ring eases in over 150ms.
 */
export function RadioDot({ checked, className }: RadioDotProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-[18px] shrink-0 rounded-full border bg-surface transition-[box-shadow,border-color] duration-150 ease-out',
        checked
          ? 'border-focus shadow-[inset_0_0_0_4.5px_var(--color-border-focus)]'
          : 'border-line-strong',
        className,
      )}
    />
  );
}
