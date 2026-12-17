'use client';

import Link from 'next/link';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { ShowMoreButton } from '@/components/ui/show-more-button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { formatClock } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';

import { MAX_SUGGESTED_TIMES, type StudyTime, type SuggestedTime } from '../api/contract';
import { useSuggestableTimes } from '../hooks/use-partners';
import { showTime, studyTimeKey } from '../lib/study-times';

/** Times shown at first; "Show more" adds the rest. */
const FIRST_SHOWN = 4;

type SuggestTimesFieldProps = {
  /** Who the request goes to: the times they're free for too come first. */
  recipientId: string;
  firstName: string;
  value: readonly StudyTime[];
  onChange: (next: StudyTime[]) => void;
  disabled?: boolean;
};

/**
 * "Suggest times" in the Connect popups (Discover, the profile and Home's Recommended
 * partners): pick up to three of your own study times from Availability. Times the other
 * person is free for too come first, tagged "You're both free". Optional: loading, a failure
 * or having no study days never stops the request going.
 */
export function SuggestTimesField({
  recipientId,
  firstName,
  value,
  onChange,
  disabled = false,
}: SuggestTimesFieldProps) {
  const t = useTranslations('Partners.connect');
  const locale = useLocale();
  const timeZone = useTimeZone();
  const legendId = useId();
  const hintId = useId();
  const listId = useId();
  const times = useSuggestableTimes(recipientId);
  const [isShowingAll, setIsShowingAll] = useState(false);

  const chosen = new Set(value.map(studyTimeKey));
  const isFull = value.length >= MAX_SUGGESTED_TIMES;
  const toggle = (time: SuggestedTime) => {
    const key = studyTimeKey(time);
    if (chosen.has(key)) {
      onChange(value.filter((entry) => studyTimeKey(entry) !== key));
      return;
    }
    if (isFull) return;
    const { date, slot, start, end } = time;
    onChange([...value, { date, slot, start, end }]);
  };

  const items = times.data?.items ?? [];
  const shown = isShowingAll ? items : items.slice(0, FIRST_SHOWN);

  return (
    <fieldset
      aria-labelledby={legendId}
      aria-describedby={hintId}
      className="flex min-w-0 flex-col gap-2"
      disabled={disabled}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p id={legendId} className="text-body-md font-medium text-fg">
          <span className="md:hidden">{t('timesOptional')}</span>
          <span className="hidden md:inline">{t('times')}</span>
        </p>
        {items.length > 0 ? (
          <span aria-live="polite" className="text-caption text-fg-tertiary">
            {t('timesCount', { count: value.length, max: MAX_SUGGESTED_TIMES })}
          </span>
        ) : (
          <span aria-hidden className="hidden text-caption text-fg-tertiary md:inline">
            {t('optional')}
          </span>
        )}
      </div>
      <p id={hintId} className="text-caption text-fg-secondary">
        {t('timesHint', { firstName, max: MAX_SUGGESTED_TIMES })}
      </p>

      {times.isPending ? (
        <div role="status" aria-label={t('timesLoading')} className="flex flex-col gap-2">
          <Bone className="h-11 rounded-lg" />
          <Bone className="h-11 rounded-lg" />
        </div>
      ) : times.isError ? (
        <p className="flex animate-fade-in items-start gap-2 rounded-lg bg-canvas px-3 py-2 text-caption text-fg-secondary">
          <ShellIcon name="info" size={14} className="mt-0.5 shrink-0 text-icon" />
          {t('timesError')}
        </p>
      ) : items.length === 0 ? (
        <p className="flex animate-fade-in items-start gap-2 rounded-lg bg-canvas px-3 py-2 text-caption text-fg-secondary">
          <ShellIcon name="calendar" size={14} className="mt-0.5 shrink-0 text-icon" />
          <span>
            {t.rich('timesNone', {
              link: (chunks) => (
                <Link
                  href={SHELL_ROUTES.availability}
                  className="rounded-sm font-medium text-link underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                >
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </p>
      ) : (
        <>
          <ul id={listId} className="flex enter-stagger flex-col gap-1.5">
            {shown.map((time) => {
              const view = showTime(time, locale, timeZone);
              const key = studyTimeKey(time);
              const isChosen = chosen.has(key);
              const isLocked = !isChosen && isFull;
              return (
                <li key={key}>
                  <label
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2',
                      'transition-[border-color,background-color,box-shadow] duration-150 ease-out',
                      'has-[:focus-visible]:shadow-focus',
                      isChosen
                        ? 'border-focus bg-brand-soft'
                        : 'border-line bg-surface hover:border-line-strong',
                      isLocked && 'cursor-not-allowed opacity-60 hover:border-line',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isChosen}
                      onChange={() => toggle(time)}
                      aria-disabled={isLocked || undefined}
                      className="size-4 shrink-0 cursor-pointer accent-action-primary focus:outline-none"
                    />
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-body-sm font-medium text-fg">{view.dayLabel}</span>
                      <span className="text-body-sm whitespace-nowrap text-fg-secondary">
                        {t('timesRange', {
                          start: formatClock(view.start),
                          end: formatClock(view.end),
                        })}
                      </span>
                      {time.bothFree ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-caption font-medium text-success-fg">
                          <ShellIcon name="check" size={12} />
                          {t('timesBothFree')}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {items.length > FIRST_SHOWN ? (
            <ShowMoreButton
              isShowingAll={isShowingAll}
              moreLabel={t('timesMore', { count: items.length - FIRST_SHOWN })}
              fewerLabel={t('timesFewer')}
              onClick={() => setIsShowingAll((all) => !all)}
              controls={listId}
              className="text-body-sm"
            />
          ) : null}
          {isFull ? (
            <p className="animate-fade-in text-caption text-fg-tertiary">
              {t('timesFull', { max: MAX_SUGGESTED_TIMES })}
            </p>
          ) : null}
        </>
      )}
    </fieldset>
  );
}
