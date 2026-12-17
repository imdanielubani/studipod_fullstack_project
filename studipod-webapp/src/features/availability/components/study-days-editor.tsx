'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { notify } from '@/components/ui/toast';
import type { ExamDay, OnboardingProgress } from '@/features/onboarding/api';
import { ExamCalendar } from '@/features/onboarding/components/exam-days/exam-calendar';
import { ExamDaysList } from '@/features/onboarding/components/exam-days/exam-days-list';
import {
  dateParts,
  isTimeRangeValid,
  newExamDay,
  resolveTimeZone,
  sortDays,
  todayIso,
  yearMonthOf,
} from '@/features/onboarding/components/exam-days/exam-days-utils';
import {
  useExamDayFormat,
  usePrimaryExamName,
} from '@/features/onboarding/components/exam-days/use-exam-days-format';
import { settingsHref } from '@/features/settings/lib/sections';
import { formatClock } from '@/lib/utilities/clock';

import { useSaveStudyDays } from '../hooks/use-save-study-days';
import {
  examMonthEnd,
  isSameStudyDays,
  mainSlot,
  splitStudyDays,
  studyDaysToSave,
  weekDates,
  weekStartOf,
  weeklyPatterns,
  type WeeklyPattern,
} from '../lib/study-days';
import { RepeatWeeklyDialog } from './repeat-weekly-dialog';
import { StudyWeek } from './study-week';
import { WeeklyPatterns } from './weekly-patterns';

const SAVED_TOAST_ID = 'availability-saved';

type View = 'month' | 'week';

type StudyDaysEditorProps = { progress: OnboardingProgress };

/**
 * The same calendar and "Your study days" list as onboarding, with the same rules: one time
 * per day, Morning, Afternoon or Evening, and an end after the start. A Month or Week view;
 * the week view lists only that week's days. Any day can be repeated every week, and runs of
 * weekly days are summed up under "Every week". Days before today drop out of the list but
 * stay saved as they were. Changes are kept on screen until Save changes; Discard changes
 * puts back what is saved.
 */
export function StudyDaysEditor({ progress }: StudyDaysEditorProps) {
  const t = useTranslations('Availability');
  const tDays = useTranslations('Onboarding.ExamDays');
  const tAuth = useTranslations('Auth.Common');
  const { shortDate } = useExamDayFormat();
  const saveDays = useSaveStudyDays();
  const contentRef = useRef<HTMLDivElement>(null);

  const [today] = useState(() => todayIso());
  const saved = splitStudyDays(progress.answers['exam-days']?.days ?? [], today);
  const [days, setDays] = useState<ExamDay[]>(() => saved.upcoming);
  const [initialMonth] = useState(() => yearMonthOf(saved.upcoming[0]?.date ?? today));
  const [view, setView] = useState<View>('month');
  const [weekStart, setWeekStart] = useState(() => weekStartOf(today));
  const [repeat, setRepeat] = useState<{ open: boolean; day: ExamDay | null }>({
    open: false,
    day: null,
  });

  const examName = usePrimaryExamName(progress) ?? t('examFallback');
  const examEnd = examMonthEnd(progress.answers.exam?.exams[0]?.month);
  const timeZone = resolveTimeZone(progress.answers.location?.timezone);
  const selected = new Set(days.map((day) => day.date));
  const isChanged = !isSameStudyDays(days, saved.upcoming);
  const week = new Set(weekDates(weekStart));
  const listed = view === 'week' ? days.filter((day) => week.has(day.date)) : days;

  const change = (update: (current: ExamDay[]) => ExamDay[]) => {
    saveDays.reset();
    setDays(update);
  };

  const toggleDay = (date: string) =>
    change((current) =>
      current.some((day) => day.date === date)
        ? current.filter((day) => day.date !== date)
        : sortDays([...current, newExamDay(date)]),
    );

  const updateDay = (next: ExamDay) =>
    change((current) => current.map((day) => (day.date === next.date ? next : day)));

  const addCopies = (copies: readonly ExamDay[]) => {
    setRepeat((current) => ({ ...current, open: false }));
    change((current) => {
      const taken = new Set(current.map((day) => day.date));
      return sortDays([...current, ...copies.filter((copy) => !taken.has(copy.date))]);
    });
  };

  const removePattern = (pattern: WeeklyPattern) => {
    const dates = new Set(pattern.dates);
    change((current) => current.filter((day) => !dates.has(day.date)));
  };

  const focusInvalidEnd = () =>
    contentRef.current?.querySelector<HTMLSelectElement>('[data-invalid-end]')?.focus();

  const save = () => {
    const invalid = days.find((day) => !isTimeRangeValid(day));
    if (invalid) {
      // In the week view the day may be in another week: open that week first.
      if (view === 'week' && !week.has(invalid.date)) {
        setWeekStart(weekStartOf(invalid.date));
        requestAnimationFrame(focusInvalidEnd);
      } else {
        focusInvalidEnd();
      }
      return;
    }
    saveDays.mutate(studyDaysToSave(saved.past, days), {
      onSuccess: () =>
        notify.success({
          id: SAVED_TOAST_ID,
          title: t('savedTitle'),
          description: t('savedBody'),
          dismissLabel: tAuth('dismiss'),
        }),
    });
  };

  const discard = () => {
    saveDays.reset();
    setDays(saved.upcoming);
  };

  const next = days[0];
  const slot = mainSlot(days);
  const patterns = weeklyPatterns(days);
  const summary = [
    t('summary', { count: days.length }),
    slot ? t('mostly', { slot }) : null,
    next
      ? t('next', {
          date: shortDate(next.date),
          start: formatClock(next.start),
          end: formatClock(next.end),
        })
      : null,
  ]
    .filter(Boolean)
    .join(t('separator'));

  const repeatButton = (day: ExamDay) => (
    <button
      type="button"
      onClick={() => setRepeat({ open: true, day })}
      className="flex cursor-pointer items-center gap-1.5 self-start rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      <ShellIcon name="refresh" size={14} />
      {t('Repeat.button', { weekday: tDays(`weekdaysLong.${dateParts(day.date).weekday}`) })}
    </button>
  );

  const hasSide = view === 'month' || patterns.length > 0;

  return (
    <div className="flex flex-1 flex-col gap-5 lg:min-h-0">
      <div className="flex flex-col gap-1">
        <p className="text-body-sm text-fg-secondary md:text-body-md">
          {t('subtitle', { exam: examName })}
        </p>
        <p className="text-body-sm font-medium text-fg">{summary}</p>
      </div>

      <div className="w-full md:w-60">
        <SegmentedControl
          label={t('view')}
          options={[
            { value: 'month', label: t('views.month') },
            { value: 'week', label: t('views.week') },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {/* From 1024px this area takes the rest of the window (at least 360px). */}
      <div ref={contentRef} className="flex flex-1 flex-col gap-5 lg:min-h-[360px]">
        {view === 'week' ? (
          <StudyWeek
            weekStart={weekStart}
            today={today}
            days={days}
            onToggle={toggleDay}
            onWeekChange={setWeekStart}
          />
        ) : null}
        <div className="flex flex-1 flex-col gap-5 lg:min-h-0 lg:flex-row">
          {hasSide ? (
            <div className="flex flex-col gap-4 lg:w-[338px] lg:shrink-0 lg:overflow-y-auto">
              {view === 'month' ? (
                <ExamCalendar
                  selected={selected}
                  onToggle={toggleDay}
                  initialMonth={initialMonth}
                  today={today}
                />
              ) : null}
              <WeeklyPatterns patterns={patterns} onRemove={removePattern} />
            </div>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-xl border border-line bg-surface p-3 md:p-4 lg:min-h-0 lg:overflow-y-auto">
            <ExamDaysList
              days={listed}
              timeZone={timeZone}
              onChange={updateDay}
              onRemove={toggleDay}
              title={view === 'week' ? t('weekListTitle') : undefined}
              renderDayFooter={repeatButton}
            />
            <Link
              href={settingsHref('location')}
              className="self-start rounded-sm text-caption font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('changeTimezone')}
            </Link>
          </div>
        </div>
      </div>

      {saveDays.isError ? (
        <Alert
          tone="danger"
          title={t('saveErrorTitle')}
          isScrolledIntoView
          actions={
            <AlertAction icon="refresh" onClick={save}>
              {t('tryAgain')}
            </AlertAction>
          }
        >
          {t('saveErrorBody')}
        </Alert>
      ) : null}

      <div className="flex shrink-0 flex-col gap-3 md:flex-row md:items-center md:justify-end">
        {isChanged ? (
          <p className="animate-fade-in text-body-sm text-fg-secondary md:mr-auto">
            {t('unsaved')}
          </p>
        ) : null}
        {isChanged ? (
          <Button variant="secondary" onClick={discard} disabled={saveDays.isPending}>
            {t('discard')}
          </Button>
        ) : null}
        <Button
          onClick={save}
          disabled={!isChanged}
          isLoading={saveDays.isPending}
          loadingLabel={t('saving')}
        >
          {t('save')}
        </Button>
      </div>

      <RepeatWeeklyDialog
        open={repeat.open}
        day={repeat.day}
        days={days}
        examEnd={examEnd}
        onCancel={() => setRepeat((current) => ({ ...current, open: false }))}
        onConfirm={addCopies}
      />
    </div>
  );
}
