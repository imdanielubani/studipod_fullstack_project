import Image from 'next/image';

import { cn } from '@/lib/utilities/cn';

type CheckBoxProps = {
  checked: boolean;
  /** Size classes; the tiles and popup rows use 18px, phone popup rows 20px. */
  className?: string;
};

/**
 * The checkbox drawn on country tiles and picker rows: radius 6 with a 12px white check on
 * the brand fill. Purely visual; the row holds a real checkbox input. The fill and the check
 * ease in over 150ms.
 */
export function CheckBox({ checked, className }: CheckBoxProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-[18px] shrink-0 place-items-center rounded-sm border transition-[background-color,border-color] duration-150 ease-out',
        checked ? 'border-transparent bg-action-primary' : 'border-line-strong bg-surface',
        className,
      )}
    >
      <Image
        src="/icons/onboarding/check-12-on-brand.svg"
        alt=""
        width={12}
        height={12}
        unoptimized
        className={cn(
          'size-3 transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-opacity',
          checked ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
        )}
      />
    </span>
  );
}
