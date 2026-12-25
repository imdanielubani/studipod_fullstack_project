'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { STEP_IDS, type StepId } from '../lib/steps';
import { formatDatesInText } from '@/lib/utilities/date-text';

type StepTrackerProps = {
  /** The step in progress, or null once setup is complete. */
  current: StepId | null;
  completed: readonly StepId[];
  /** Saved answer shown under each completed step, e.g. "United Kingdom · London". */
  summaries: Partial<Record<StepId, string>>;
};

/**
 * Vertical tracker in the desktop sidebar: a 28px circle per step joined by 2×14 connectors.
 * Completed steps show a white tick on blue with their saved answer; the current step is a
 * white circle with "In progress"; the rest are dimmed white (not link-blue: the tracker
 * shows progress and isn't clickable). Circles and connectors ease to
 * their new colour as the candidate moves on.
 */
export function StepTracker({ current, completed, summaries }: StepTrackerProps) {
  const t = useTranslations('Onboarding');

  return (
    <ol aria-label={t('Shell.trackerLabel')} className="flex flex-col">
      {STEP_IDS.map((step, index) => {
        const isCurrent = step === current;
        const isDone = !isCurrent && completed.includes(step);
        const sublabel = isCurrent
          ? t('Shell.inProgress')
          : isDone
            ? step === 'welcome'
              ? t('Shell.gettingStarted')
              : formatDatesInText(summaries[step] ?? '') || undefined
            : undefined;
        const isLast = index === STEP_IDS.length - 1;

        return (
          <li key={step} aria-current={isCurrent ? 'step' : undefined}>
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full border text-caption font-medium',
                  'transition-[background-color,border-color,color] duration-300 ease-out',
                  isDone && 'border-transparent bg-action-primary',
                  isCurrent && 'border-transparent bg-surface text-link',
                  !isDone && !isCurrent && 'border-white/18 bg-white/8 text-white/60',
                )}
              >
                {isDone ? (
                  <Image
                    src="/icons/onboarding/check-16-on-brand.svg"
                    alt=""
                    width={16}
                    height={16}
                    unoptimized
                    className="animate-pop"
                  />
                ) : (
                  <span aria-hidden>{index + 1}</span>
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={cn(
                    'text-body-md font-medium transition-colors duration-300 ease-out',
                    isDone || isCurrent ? 'text-on-brand' : 'text-white/60',
                  )}
                >
                  {t(`Steps.${step}`)}
                  {isDone ? <span className="sr-only"> ({t('Shell.completed')})</span> : null}
                </span>
                {sublabel ? (
                  <span
                    key={sublabel}
                    className={cn(
                      'animate-fade-in truncate text-caption',
                      isCurrent ? 'text-on-sidebar' : 'text-on-sidebar-muted',
                    )}
                  >
                    {sublabel}
                  </span>
                ) : null}
              </span>
            </div>
            {isLast ? null : (
              <div aria-hidden className="py-0.5 pl-[13px]">
                <span
                  className={cn(
                    'block h-3.5 w-0.5 transition-colors duration-300 ease-out',
                    isDone ? 'bg-action-primary' : 'bg-white/18',
                  )}
                />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
