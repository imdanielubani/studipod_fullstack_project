'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef } from 'react';

import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { notify } from '@/components/ui/toast';
import { formatClock } from '@/lib/utilities/clock';
import { DATE_FORMATS, numericDate, WEEK_STARTS } from '@/lib/utilities/date-preferences';

import { settingsHref } from '../../lib/sections';
import { useSaveLanguage } from '../../hooks/use-language-preferences';
import { useSavedTimezone } from '../../hooks/use-saved-timezone';
import { formatDay } from '../../lib/sample-settings';
import {
  useSettingsStore,
  type DateFormat,
  type TimeFormat,
  type WeekStart,
} from '../../lib/settings-store';
import { Hint, SettingsCard, useSettingsToast } from '../settings-ui';

/** The example day in the lists: an afternoon, so 24- and 12-hour differ. */
const EXAMPLE = new Date(2026, 10, 26, 19, 0);

/**
 * A new time format redraws the page (so every time follows it); this brings focus back to
 * the choice that was just made.
 */
let isTimeFormatJustChanged = false;

/** "Thu 26 Nov 2026", "26/11/2026" or "2026-11-26" for one day, whatever is chosen now. */
export function formatWith(format: DateFormat, date: Date): string {
  return numericDate(date, format) ?? formatDay(date, { withYear: true, format });
}

/**
 * Language & region (design "Settings — language & region"): app language (English only
 * for now), and how dates, times and weeks look. Each choice applies straight away and is
 * saved to the account, so every device follows it; it goes back if it can't be saved.
 */
export function LanguageSettings() {
  const t = useTranslations('Settings.Language');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const titleId = useId();
  const timeLabelId = useId();
  const timeFormatRef = useRef<HTMLDivElement>(null);
  const language = useSettingsStore((state) => state.language);
  const save = useSaveLanguage();
  const timezone = useSavedTimezone();

  const change = (patch: Partial<typeof language>) => {
    if (patch.timeFormat && patch.timeFormat !== language.timeFormat) {
      isTimeFormatJustChanged = true;
    }
    toast('settings-saved', tc('savedTitle'), t('savedBody'));
    void save(patch).then((isSaved) => {
      if (isSaved) return;
      notify.error({
        id: 'settings-saved',
        title: t('failedTitle'),
        description: t('failedBody'),
        dismissLabel: tc('dismiss'),
      });
    });
  };

  useEffect(() => {
    if (!isTimeFormatJustChanged) return;
    isTimeFormatJustChanged = false;
    timeFormatRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, []);

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      <SelectField
        appearance="outline"
        label={t('app')}
        placeholder={t('appValue')}
        sheetTitle={t('app')}
        closeLabel={tc('close')}
        options={[{ value: 'en-GB', label: t('appValue') }]}
        value={language.app}
        onChange={() => undefined}
      />
      <Hint className="-mt-2">{t('appHint')}</Hint>

      <div className="flex flex-col gap-4 @md:flex-row">
        <SelectField
          appearance="outline"
          label={t('dateFormat')}
          placeholder={t('dateFormat')}
          sheetTitle={t('dateFormat')}
          closeLabel={tc('close')}
          options={DATE_FORMATS.map((format) => ({
            value: format,
            label: formatWith(format, EXAMPLE),
          }))}
          value={language.dateFormat}
          onChange={(dateFormat) => change({ dateFormat: dateFormat as DateFormat })}
          className="@md:flex-1"
        />
        <SelectField
          appearance="outline"
          label={t('weekStart')}
          placeholder={t('weekStart')}
          sheetTitle={t('weekStart')}
          closeLabel={tc('close')}
          options={WEEK_STARTS.map((day) => ({ value: day, label: t(`weekStarts.${day}`) }))}
          value={language.weekStart}
          onChange={(weekStart) => change({ weekStart: weekStart as WeekStart })}
          className="@md:flex-1"
        />
      </div>

      <div ref={timeFormatRef} className="flex flex-col gap-2">
        <span id={timeLabelId} className="text-body-md font-medium text-fg">
          {t('timeFormat')}
        </span>
        <SegmentedControl<TimeFormat>
          labelledBy={timeLabelId}
          options={[
            { value: '12h', label: t('time12', { example: formatClock('19:00', '12h') }) },
            { value: '24h', label: t('time24', { example: formatClock('19:00', '24h') }) },
          ]}
          value={language.timeFormat}
          onChange={(timeFormat) => change({ timeFormat })}
        />
      </div>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-body-sm text-fg-secondary">
        {t('timezone', { zone: timezone })}
        <Link
          href={settingsHref('location')}
          className="font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('changeRegion')}
        </Link>
      </p>
    </SettingsCard>
  );
}
