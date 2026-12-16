'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';

import { ShowMoreButton } from '@/components/ui/show-more-button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';
import { pagedList } from '@/lib/utilities/paged-list';

import type { PersonExam } from '../api/contract';

/** Small rounded label: "93% match", "Online now", "Next: Today · 19:00". */
export const PILL =
  'inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium whitespace-nowrap';

export const PILL_TONES = {
  success: 'bg-success-bg text-success-fg',
  brand: 'bg-brand-soft text-link',
  neutral: 'bg-subtle text-fg-secondary',
  info: 'bg-info-bg text-info-fg',
} as const;

export function Pill({
  tone,
  className,
  children,
}: {
  tone: keyof typeof PILL_TONES;
  className?: string;
  children: ReactNode;
}) {
  return <span className={cn(PILL, PILL_TONES[tone], className)}>{children}</span>;
}

type PersonAvatarProps = ComponentProps<typeof Avatar> & { isOnline?: boolean };

/** Initials avatar with the green "online" dot at the bottom right. */
export function PersonAvatar({ isOnline, className, ...avatarProps }: PersonAvatarProps) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <Avatar {...avatarProps} />
      {isOnline ? (
        <span
          aria-hidden
          className="absolute right-0 bottom-0 size-3 animate-pop rounded-full border-2 border-surface bg-icon-success"
        />
      ) : null}
    </span>
  );
}

/** Shared textarea look (filled, white with a focus ring while typing). */
export const TEXTAREA = cn(
  'w-full resize-none rounded-md border border-line bg-subtle px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
  'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
  'focus:border-focus focus:bg-surface focus:shadow-focus',
);

/** White bordered card that most of the page sits on. */
export const CARD = 'rounded-2xl border border-line bg-surface';

/**
 * Tablet and desktop: the one part of Find partners that scrolls, without a scrollbar.
 * The 4px of padding, taken back with negative margins, keeps focus rings from being cut.
 */
export const SCROLL_AREA =
  'scrollbar-none md:-m-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain md:p-1';

/** Exams shown at first and added by each "Show more" (someone may have up to 1000). */
const EXAMS_PAGE = 8;

type PartnerExamListProps = {
  exams: readonly PersonExam[];
  /** "Final FRCA · Sep 2027". */
  labelOf: (exam: PersonExam) => string;
  /** Read after a shared exam's name by screen readers: "you both prepare for it". */
  sharedLabel: string;
  label: string;
  className?: string;
};

/**
 * The exams someone prepares for, as small pills: the ones you share in the brand colour
 * with a tick (and said out loud), related ones (same category as one of yours) in blue
 * tagged "Related", the others neutral. A long list shows a few and grows with "Show more".
 * Entering pills fade in one after another, and stay still with reduced motion.
 */
export function PartnerExamList({
  exams,
  labelOf,
  sharedLabel,
  label,
  className,
}: PartnerExamListProps) {
  const t = useTranslations('Partners.profile');
  const listId = useId();
  const [shownCount, setShownCount] = useState(EXAMS_PAGE);
  const { shown, next, canShowFewer } = pagedList(exams, shownCount, EXAMS_PAGE);
  return (
    <div className={cn('flex flex-col items-start gap-1', className)}>
      <ul id={listId} aria-label={label} className="flex enter-stagger flex-wrap gap-1.5">
        {shown.map((exam) => (
          <li key={exam.id}>
            <Pill
              tone={exam.shared ? 'brand' : exam.related ? 'info' : 'neutral'}
              className="gap-1 whitespace-normal"
            >
              {exam.shared ? <ShellIcon name="check" size={12} className="shrink-0" /> : null}
              {labelOf(exam)}
              {exam.shared ? <span className="sr-only">{`, ${sharedLabel}`}</span> : null}
              {exam.related ? (
                <>
                  <span aria-hidden className="font-normal">
                    {` · ${t('examRelatedTag')}`}
                  </span>
                  <span className="sr-only">{`, ${t('examRelated')}`}</span>
                </>
              ) : null}
            </Pill>
          </li>
        ))}
      </ul>
      {next > 0 || canShowFewer ? (
        <ShowMoreButton
          isShowingAll={canShowFewer}
          moreLabel={t('examsShowMore', { count: next })}
          fewerLabel={t('examsShowFewer')}
          onClick={() => setShownCount((count) => (canShowFewer ? EXAMS_PAGE : count + EXAMS_PAGE))}
          controls={listId}
          className="text-caption"
        />
      ) : null}
    </div>
  );
}
