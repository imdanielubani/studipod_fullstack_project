import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** White content card: 1px border, radius xl, small elevation, 24px padding. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn(
        'flex flex-col rounded-xl border border-line bg-surface p-6 shadow-elevation-sm',
        className,
      )}
      {...props}
    />
  );
}

type IconCircleProps = {
  icon: LucideIcon;
  /** 32 (activity rows), 36 (card header, list rows) or 40 (feature rows). */
  size?: 32 | 36 | 40;
  tone?: 'neutral' | 'success' | 'warning' | 'brand';
  className?: string;
};

const circleSizes = {
  32: { box: 'size-8', icon: 'size-4' },
  36: { box: 'size-9', icon: 'size-[18px]' },
  40: { box: 'size-10', icon: 'size-5' },
} as const;

const circleTones = {
  neutral: 'bg-subtle text-icon-strong',
  success: 'bg-success-bg text-icon-success',
  warning: 'bg-warning-bg text-icon-warning',
  brand: 'bg-brand-soft text-icon-brand',
} as const;

/** Icon in a soft circle, as used in card headers and list rows. */
export function IconCircle({
  icon: Icon,
  size = 36,
  tone = 'neutral',
  className,
}: IconCircleProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        circleSizes[size].box,
        circleTones[tone],
        className,
      )}
    >
      <Icon className={circleSizes[size].icon} />
    </span>
  );
}

type CardHeaderProps = {
  icon: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Optional action on the right (for example a secondary button). */
  action?: ReactNode;
  /** Heading level for the title; cards inside a page use h2. */
  as?: 'h2' | 'h3';
  titleId?: string;
};

/** Top of a content card: icon in a soft circle, title, one-line subtitle, optional action. */
export function CardHeader({
  icon,
  title,
  subtitle,
  action,
  as: Heading = 'h2',
  titleId,
}: CardHeaderProps) {
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
      <IconCircle icon={icon} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Heading id={titleId} className="text-h4 font-semibold text-fg">
          {title}
        </Heading>
        {subtitle ? <p className="text-caption text-fg-secondary">{subtitle}</p> : null}
      </div>
      {/* Phones: the action goes full width under the title. */}
      {action ? (
        <div className="w-full sm:w-auto sm:shrink-0 [&>*]:w-full sm:[&>*]:w-auto">{action}</div>
      ) : null}
    </div>
  );
}
