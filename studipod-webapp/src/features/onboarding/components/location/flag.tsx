import Image from 'next/image';

import { cn } from '@/lib/utilities/cn';

type FlagProps = {
  code: string;
  /** Size classes for the box; defaults to 24×16. */
  className?: string;
};

/**
 * Country flag: a 24×16 (or 20×14) box with a 3px radius and a hairline drawn over the
 * artwork, which fills the box 1px past its edge so no white shows at the corners.
 * The flags are small WebP images, sharp on 3x screens at this size (about 1 KB each).
 * Lazy-loaded, so a long country list only fetches the rows on screen.
 */
export function Flag({ code, className }: FlagProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative h-4 w-6 shrink-0 overflow-hidden rounded-[3px]',
        'after:absolute after:inset-0 after:rounded-[3px] after:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.1)]',
        className,
      )}
    >
      <Image
        src={`/flags/${code.toLowerCase()}.webp`}
        alt=""
        width={24}
        height={16}
        unoptimized
        className="absolute -inset-px size-[calc(100%+2px)] max-w-none object-cover"
      />
    </span>
  );
}
