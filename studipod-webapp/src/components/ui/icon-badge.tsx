import Image from 'next/image';

import { cn } from '@/lib/utilities/cn';

const SIZES = {
  /** Dialog badges: 44px circle, 22px icon. */
  sm: { box: 'size-11', icon: 22 },
  /** Status badges: 56px circle, 28px icon. */
  md: { box: 'size-14', icon: 28 },
  /** Success badges: 64px circle, 32px icon. */
  lg: { box: 'size-16', icon: 32 },
} as const;

const TONES = {
  brand: 'bg-brand-soft',
  success: 'bg-success-bg',
  warning: 'bg-warning-bg',
  danger: 'bg-danger-bg',
  neutral: 'bg-neutral-bg',
} as const;

type IconBadgeProps = {
  icon: string;
  size: keyof typeof SIZES;
  tone: keyof typeof TONES;
  className?: string;
};

/** Round icon badge above a heading (design "Badge/*"). Decorative. */
export function IconBadge({ icon, size, tone, className }: IconBadgeProps) {
  const { box, icon: iconSize } = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn('grid shrink-0 place-items-center rounded-full', box, TONES[tone], className)}
    >
      <Image src={icon} alt="" width={iconSize} height={iconSize} unoptimized />
    </span>
  );
}
