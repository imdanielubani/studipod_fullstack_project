'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { settingsHref } from '@/features/settings/lib/sections';
import { cn } from '@/lib/utilities/cn';

import { TIMEZONE_RANGES, type DiscoverFacets, type PartnersOverview } from '../../api/contract';
import {
  countryOptions,
  placeOptions,
  type DiscoverFilters,
  type PlaceOption,
} from '../../lib/discover-filters';

type FilterFieldsProps = {
  filters: DiscoverFilters;
  onChange: (patch: Partial<DiscoverFilters>) => void;
  /** My exams, the filter options and the rules, from the backend. */
  overview: PartnersOverview;
  /** The chosen exam's languages and countries; null until known (the overview's are used). */
  facets: DiscoverFacets | null;
};

/** "Any" in the language and country menus. */
const ANY = 'any';

const HINT = 'text-caption text-fg-tertiary';
const OFF_HINT = 'animate-fade-in text-caption text-fg-secondary';
const HINT_LINK =
  'rounded-sm font-medium text-link underline-offset-4 hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/** A menu row; the count of candidates shows in grey on the right once the exam's are known. */
const toOption = (entry: PlaceOption, label = entry.label) => ({
  value: entry.code,
  label,
  ...(entry.count === undefined ? {} : { meta: String(entry.count) }),
});

function Group({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <fieldset aria-labelledby={titleId} className="flex flex-col gap-2.5">
      <legend id={titleId} className="mb-2.5 text-body-md font-semibold text-fg">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/**
 * The filter controls (design "Filters"): exam (from My exams), my schedule, timezone range,
 * educational level, language and country ("My country" first). Shared by the desktop column
 * and the tablet and phone panel. The exam comes first: until one is chosen, the other
 * filters are greyed out and can't be changed. A filter that needs something the candidate
 * hasn't given (a timezone, exam days) is turned off with a link to where they add it.
 */
export function FilterFields({ filters, onChange, overview, facets }: FilterFieldsProps) {
  const t = useTranslations('Partners.filters');
  const common = useTranslations('Partners');
  const timezoneLabelId = useId();
  const timezoneHintId = useId();
  const scheduleHintId = useId();
  const examHintId = useId();
  const hasExam = filters.exam !== null;
  const { myExams, options, rules } = overview;
  const { hasTimezone, hasSchedule } = overview.viewer;
  const languages = placeOptions(facets?.languages, options.languages, filters.language);
  const countries = countryOptions(facets, overview, filters.country);

  const toggleEducation = (level: string) =>
    onChange({
      education: filters.education.includes(level)
        ? filters.education.filter((entry) => entry !== level)
        : [...filters.education, level],
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <SelectField
          label={t('exam')}
          placeholder={t('examPlaceholder')}
          sheetTitle={t('examSheet')}
          closeLabel={common('close')}
          isCentredOnPhone
          options={myExams.map((exam) => ({ value: exam.id, label: exam.name }))}
          value={filters.exam}
          onChange={(value) => onChange({ exam: value })}
        />
        <p
          id={examHintId}
          key={String(hasExam)}
          className={cn(
            'animate-fade-in text-caption',
            hasExam ? 'text-fg-tertiary' : 'font-medium text-link',
          )}
        >
          {t(hasExam ? 'examHint' : 'examFirst')}
        </p>
      </div>

      {/* A disabled fieldset turns off every control inside it at once. */}
      <fieldset
        disabled={!hasExam}
        aria-describedby={hasExam ? undefined : examHintId}
        className="flex min-w-0 flex-col gap-6 transition-opacity duration-150 ease-out disabled:opacity-50"
      >
        <Group title={t('availability')}>
          <Checkbox
            label={t('matchSchedule')}
            checked={filters.matchSchedule && hasSchedule}
            disabled={!hasSchedule}
            aria-describedby={scheduleHintId}
            onChange={(event) => onChange({ matchSchedule: event.target.checked })}
          />
          <p id={scheduleHintId} className={hasSchedule ? HINT : OFF_HINT}>
            {hasSchedule
              ? t('matchScheduleHint')
              : t.rich('matchScheduleOff', {
                  link: (chunks) => (
                    <Link href={SHELL_ROUTES.myExams} className={HINT_LINK}>
                      {chunks}
                    </Link>
                  ),
                })}
          </p>
        </Group>

        <div className="flex flex-col gap-2.5">
          <p id={timezoneLabelId} className="text-body-md font-semibold text-fg">
            {t('timezone')}
          </p>
          <SegmentedControl
            labelledBy={timezoneLabelId}
            options={TIMEZONE_RANGES.map((value) => ({
              value,
              label: t(`timezones.${value}`, { hours: rules.nearTimezoneHours }),
            }))}
            value={hasTimezone ? filters.timezone : 'any'}
            disabled={!hasTimezone}
            onChange={(value) => onChange({ timezone: value })}
          />
          {hasTimezone ? null : (
            <p id={timezoneHintId} className={OFF_HINT}>
              {t.rich('timezoneOff', {
                link: (chunks) => (
                  <Link href={settingsHref('location')} className={HINT_LINK}>
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>

        <Group title={t('education')}>
          {options.educationLevels.map((level) => (
            <Checkbox
              key={level.id}
              label={level.label}
              checked={filters.education.includes(level.id)}
              onChange={() => toggleEducation(level.id)}
            />
          ))}
        </Group>

        <SelectField
          label={t('language')}
          placeholder={t('language')}
          sheetTitle={t('languageSheet')}
          closeLabel={common('close')}
          isCentredOnPhone
          options={[
            { value: ANY, label: t('languages.any') },
            ...languages.map((entry) => toOption(entry)),
          ]}
          value={filters.language ?? ANY}
          onChange={(value) => onChange({ language: value === ANY ? null : value })}
        />

        <SelectField
          label={t('country')}
          placeholder={t('country')}
          sheetTitle={t('countrySheet')}
          closeLabel={common('close')}
          isCentredOnPhone
          options={[
            { value: ANY, label: t('countries.all') },
            ...(countries.home
              ? [toOption(countries.home, t('countries.mine', { country: countries.home.label }))]
              : []),
            ...countries.others.map((entry) => toOption(entry)),
          ]}
          value={filters.country ?? ANY}
          onChange={(value) => onChange({ country: value === ANY ? null : value })}
        />
      </fieldset>
    </div>
  );
}
