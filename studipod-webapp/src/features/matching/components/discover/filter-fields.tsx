'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { cn } from '@/lib/utilities/cn';

import {
  EDUCATION_LEVELS,
  FILTER_COUNTRIES,
  LANGUAGES,
  MY_EXAMS,
  TIMEZONE_RANGES,
  type CountryFilter,
  type DiscoverFilters,
  type Language,
  type MyExamId,
} from '../../lib/sample-partners';

type FilterFieldsProps = {
  filters: DiscoverFilters;
  onChange: (patch: Partial<DiscoverFilters>) => void;
};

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
export function FilterFields({ filters, onChange }: FilterFieldsProps) {
  const t = useTranslations('Partners.filters');
  const common = useTranslations('Partners');
  const timezoneLabelId = useId();
  const examHintId = useId();
  const hasExam = filters.exam !== null;

  const toggleEducation = (level: DiscoverFilters['education'][number]) =>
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
          options={MY_EXAMS.map((exam) => ({ value: exam.id, label: exam.name }))}
          value={filters.exam}
          onChange={(value) => onChange({ exam: value as MyExamId })}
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
            options={TIMEZONE_RANGES.map((value) => ({ value, label: t(`timezones.${value}`) }))}
            value={filters.timezone}
            onChange={(value) => onChange({ timezone: value })}
          />
        </div>

        <Group title={t('education')}>
          {EDUCATION_LEVELS.map((level) => (
            <Checkbox
              key={level}
              label={t(`educationLevels.${level}`)}
              checked={filters.education.includes(level)}
              onChange={() => toggleEducation(level)}
            />
          ))}
        </Group>

        <SelectField
          label={t('language')}
          placeholder={t('language')}
          sheetTitle={t('languageSheet')}
          closeLabel={common('close')}
          isCentredOnPhone
          options={LANGUAGES.map((value) => ({ value, label: t(`languages.${value}`) }))}
          value={filters.language}
          onChange={(value) => onChange({ language: value as Language })}
        />

        <div className="flex flex-col gap-3">
          <SelectField
            label={t('country')}
            placeholder={t('country')}
            sheetTitle={t('countrySheet')}
            closeLabel={common('close')}
            isCentredOnPhone
            options={FILTER_COUNTRIES.map((value) => ({ value, label: t(`countries.${value}`) }))}
            value={filters.country}
            onChange={(value) => onChange({ country: value as CountryFilter })}
          />
          <Checkbox
            label={t('onlyMyCountry', { country: 'UK' })}
            checked={filters.onlyMyCountry}
            onChange={(event) => onChange({ onlyMyCountry: event.target.checked })}
          />
        </div>
      </fieldset>
    </div>
  );
}
