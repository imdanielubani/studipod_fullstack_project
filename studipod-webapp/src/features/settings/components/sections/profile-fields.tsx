'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field-message';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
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

/** "Your profile is 90% complete" with Add photo, shown until there is a photo. */
export function CompletionCard({
  percent,
  onAddPhoto,
}: {
  percent: number;
  onAddPhoto: () => void;
}) {
  const t = useTranslations('Settings.Profile');
  return (
    <SettingsCard tone="brand" className="animate-enter">
      <div className="flex flex-col gap-3 @md:flex-row @md:items-center">
        <div
          role="img"
          aria-label={t('completion', { percent })}
          className="grid size-12 shrink-0 place-items-center rounded-full text-body-sm font-semibold text-link"
          style={{
            background: `conic-gradient(var(--color-brand-primary) ${percent * 3.6}deg, var(--color-line) 0deg)`,
          }}
        >
          <span className="grid size-10 place-items-center rounded-full bg-brand-soft" aria-hidden>
            {t('completion', { percent })}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body-md font-semibold text-fg">{t('completionTitle', { percent })}</p>
          <p className="text-body-sm text-fg-secondary">{t('completionBody')}</p>
        </div>
        <Button size="md" onClick={onAddPhoto} className="gap-1.5 self-start @md:self-center">
          <ShellIcon name="plus" size={16} />
          {t('addPhoto')}
        </Button>
      </div>
    </SettingsCard>
  );
}

/** "About you": plain text with a character count; the error shows under it. */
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
    <div className="flex flex-col gap-1.5">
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
          'min-h-[88px] w-full resize-y rounded-md border border-line-strong bg-surface px-4 py-3 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
          error && 'border-danger',
        )}
      />
      <div className="flex items-start justify-between gap-3">
        {error ? <FieldMessage id={errorId}>{error}</FieldMessage> : <span />}
        <p id={countId} className="shrink-0 text-caption text-fg-tertiary tabular-nums">
          {t('aboutCount', { count: value.length, max: ABOUT_MAX })}
        </p>
      </div>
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
  const labelId = useId();
  return (
    <div className="flex flex-col gap-2 @md:flex-1">
      <span id={labelId} className="text-body-md font-medium text-fg">
        {t('partnerLevel')}
      </span>
      <SegmentedControl
        labelledBy={labelId}
        options={PARTNER_LEVELS.map((level) => ({
          value: level,
          label: t(`partnerLevels.${level}`),
        }))}
        value={value}
        onChange={onChange}
        className="[&_label]:text-caption"
      />
    </div>
  );
}

/** The exam, read only: it is changed in My examinations. */
export function ExamField({ label }: { label: string }) {
  const t = useTranslations('Settings.Profile');
  return (
    <div className="flex flex-col gap-1.5 @md:flex-1">
      <TextField appearance="outline" label={t('exam')} value={label} readOnly disabled />
      <Hint>
        {t('examHintLead')}{' '}
        <Link href={SHELL_ROUTES.myExams} className="font-medium text-link hover:underline">
          {t('examHintLink')}
        </Link>
      </Hint>
    </div>
  );
}
