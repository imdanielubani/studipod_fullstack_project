'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { cn } from '@/lib/utilities/cn';

import { TIMEZONE_RANGES, type PartnersOverview } from '../../api/contract';
import type { DiscoverFilters } from '../../lib/discover-filters';

type FilterFieldsProps = {
  filters: DiscoverFilters;
  onChange: (patch: Partial<DiscoverFilters>) => void;
  /** My exams, the filter options and the rules, from the backend. */
  overview: PartnersOverview;
};

/** "Any" in the language and country menus. */
const ANY = 'any';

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
 * The filter controls (design "Filters"): exam (from My exams), the onboarding schedule,
 * timezone range, educational level, language and country. Shared by the desktop column
 * and the tablet and phone panel. The exam comes first: until one is chosen, the other
 * filters are greyed out and can't be changed.
 */
export function FilterFields({ filters, onChange, overview }: FilterFieldsProps) {
  const t = useTranslations('Partners.filters');
  const common = useTranslations('Partners');
  const timezoneLabelId = useId();
  const examHintId = useId();
  const hasExam = filters.exam !== null;
  const { myExams, options, rules, homeCountry } = overview;
  const homeLabel =
    options.countries.find((entry) => entry.code === homeCountry)?.label ?? homeCountry;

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
            checked={filters.matchSchedule}
            onChange={(event) => onChange({ matchSchedule: event.target.checked })}
          />
          <p className="text-caption text-fg-tertiary">{t('matchScheduleHint')}</p>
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
            value={filters.timezone}
            onChange={(value) => onChange({ timezone: value })}
          />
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
            ...options.languages.map((entry) => ({ value: entry.code, label: entry.label })),
          ]}
          value={filters.language ?? ANY}
          onChange={(value) => onChange({ language: value === ANY ? null : value })}
        />

        <div className="flex flex-col gap-3">
          <SelectField
            label={t('country')}
            placeholder={t('country')}
            sheetTitle={t('countrySheet')}
            closeLabel={common('close')}
            isCentredOnPhone
            options={[
              { value: ANY, label: t('countries.all') },
              ...options.countries.map((entry) => ({ value: entry.code, label: entry.label })),
            ]}
            value={filters.country ?? ANY}
            onChange={(value) => onChange({ country: value === ANY ? null : value })}
          />
          <Checkbox
            label={t('onlyMyCountry', { country: homeLabel })}
            checked={filters.onlyMyCountry}
            onChange={(event) => onChange({ onlyMyCountry: event.target.checked })}
          />
        </div>
      </fieldset>
    </div>
  );
}
