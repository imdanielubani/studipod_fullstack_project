'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { CompletionRing } from '@/components/ui/completion-ring';
import { FieldMessage } from '@/components/ui/field-message';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import {
  ABOUT_MAX,
  PARTNER_LEVELS,
  SESSION_LENGTHS,
  type PartnerLevel,
} from '../../lib/sample-settings';
import { Hint, SettingsCard, TextButton } from '../settings-ui';

// Parts of Settings › Profile shared by the sample and the API versions.

const CUSTOM = 'custom';

/** Catalogue or sample options as the select fields take them. */
export const toOptions = (
  options: readonly { id: string; label: string; shortLabel?: string; meta?: string }[],
) =>
  options.map((option) => ({
    value: option.id,
    label: option.label,
    shortLabel: option.shortLabel,
  }));

/**
 * "Your profile is 90% complete" with Add photo, shown until there is a photo (design
 * "Completion"). A light blue card on every size so it stands out, with the same progress
 * ring as the home dashboard (56px, white inside). Phones: stacked. Tablet and desktop:
 * a row of the panel with the ring beside the words and the button.
 */
export function CompletionCard({
  percent,
  onAddPhoto,
}: {
  percent: number;
  onAddPhoto: () => void;
}) {
  const t = useTranslations('Settings.Profile');
  return (
    <SettingsCard tone="brand" className="animate-enter max-md:p-5">
      <div className="flex flex-col items-start gap-3 md:flex-row md:items-center md:gap-4">
        <CompletionRing
          percent={percent}
          size={56}
          trackClassName="stroke-line-brand"
          className="bg-surface"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-body-md font-medium text-fg">{t('completionTitle', { percent })}</p>
          <p className="text-body-sm text-fg-secondary">{t('completionBody')}</p>
        </div>
        <Button size="sm" onClick={onAddPhoto} className="shrink-0">
          {t('addPhoto')}
        </Button>
      </div>
    </SettingsCard>
  );
}

/** "Bio (optional)": plain text with a character count under it; an error shows above the count. */
export function AboutField({
  value,
  onChange,
  error = null,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
}) {
  const t = useTranslations('Settings.Profile');
  const id = useId();
  const countId = useId();
  const errorId = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-body-md font-medium text-fg">
        {t('about')}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={ABOUT_MAX}
        placeholder={t('aboutPlaceholder')}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${errorId} ${countId}` : countId}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'min-h-[88px] w-full resize-y rounded-md border border-line-strong bg-surface p-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
          error && 'border-danger',
        )}
      />
      {error ? <FieldMessage id={errorId}>{error}</FieldMessage> : null}
      <p id={countId} className="text-caption text-fg-tertiary tabular-nums">
        {t('aboutCount', { count: value.length, max: ABOUT_MAX })}
      </p>
    </div>
  );
}

/** Usual session length: the presets, or Custom (the onboarding popup sets 5 to 180). */
export function SessionLengthField({
  minutes,
  isCustom,
  onPreset,
  onOpenCustom,
}: {
  minutes: number;
  isCustom: boolean;
  onPreset: (minutes: number) => void;
  onOpenCustom: () => void;
}) {
  const t = useTranslations('Settings.Profile');
  const labelId = useId();
  const options = [
    ...SESSION_LENGTHS.map((preset) => ({
      value: String(preset),
      label: t('minutes', { minutes: preset }),
    })),
    { value: CUSTOM, label: t('custom') },
  ];
  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-body-md font-medium text-fg">
        {t('sessionLength')}
      </span>
      <SegmentedControl
        labelledBy={labelId}
        options={options}
        value={isCustom ? CUSTOM : String(minutes)}
        onChange={(value) => (value === CUSTOM ? onOpenCustom() : onPreset(Number(value)))}
      />
      {isCustom ? (
        <p className="flex animate-fade-in items-center gap-2 text-caption text-fg-secondary">
          {t('customSet', { minutes })}
          <TextButton
            className="text-caption"
            aria-label={t('customChangeLabel', { minutes })}
            onClick={onOpenCustom}
          >
            {t('customChange')}
          </TextButton>
        </p>
      ) : (
        <Hint>{t('sessionHint')}</Hint>
      )}
    </div>
  );
}

/** Partner level: a similar level to them, or anyone preparing for their exam. */
export function PartnerLevelField({
  value,
  onChange,
}: {
  value: PartnerLevel;
  onChange: (level: PartnerLevel) => void;
}) {
  const t = useTranslations('Settings.Profile');
  const tc = useTranslations('Settings.Common');
  return (
    <SelectField
      appearance="outline"
      label={t('partnerLevel')}
      placeholder={t('partnerLevel')}
      sheetTitle={t('partnerLevel')}
      closeLabel={tc('close')}
      options={PARTNER_LEVELS.map((level) => ({
        value: level,
        label: t(`partnerLevels.${level}`),
      }))}
      value={value}
      onChange={(level) => {
        const chosen = PARTNER_LEVELS.find((item) => item === level);
        if (chosen) onChange(chosen);
      }}
      className="@md:flex-1"
    />
  );
}

/**
 * The exam (design "Field/Exam"): it looks like the other lists, and opens My examinations,
 * where exams are added and changed.
 */
export function ExamField({ label }: { label: string }) {
  const t = useTranslations('Settings.Profile');
  const hintId = useId();
  return (
    <div className="flex flex-col gap-2">
      <span aria-hidden className="text-body-md font-medium text-fg">
        {t('exam')}
      </span>
      <Link
        href={SHELL_ROUTES.myExams}
        aria-describedby={hintId}
        aria-label={t('examOpen', { exam: label })}
        className={cn(
          'flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface pr-4 pl-3 text-body-md text-fg',
          'transition-[border-color,box-shadow] duration-150 ease-out hover:border-fg-tertiary focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <ShellIcon name="chev" size={16} className="text-icon" />
      </Link>
      <Hint id={hintId}>{t('examHint')}</Hint>
    </div>
  );
}

/**
 * After a new category (design "category changed"), the Profession list opens on its own so
 * the person picks a profession from it. `isReady` waits for that category's professions.
 */
export function useOpenProfessionsAfterCategory(categoryId: string | null, isReady: boolean) {
  const triggerRef = useRef<HTMLButtonElement | HTMLInputElement | null>(null);
  const isPending = useRef(false);
  useEffect(() => {
    if (!isPending.current || !isReady || !categoryId) return;
    isPending.current = false;
    triggerRef.current?.click();
  }, [categoryId, isReady]);
  return {
    triggerRef,
    openAfterChange: () => {
      isPending.current = true;
    },
  };
}
