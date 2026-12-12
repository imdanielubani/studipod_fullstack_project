'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { TEXTAREA } from '@/features/matching/components/partner-bits';
import { cn } from '@/lib/utilities/cn';

import { APPEAL_MESSAGE_MAX, APPEAL_MESSAGE_MIN } from '../api';

/** Whether an appeal is long enough to send (spaces at either end don't count). */
export function isAppealReady(message: string): boolean {
  const length = message.trim().length;
  return length >= APPEAL_MESSAGE_MIN && length <= APPEAL_MESSAGE_MAX;
}

type AppealFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** Shown once Send was pressed with too little written. */
  isTooShort: boolean;
  disabled?: boolean;
};

/** The appeal's text box with its hint and a character count (the dialog and /appeal). */
export function AppealField({ value, onChange, isTooShort, disabled = false }: AppealFieldProps) {
  const t = useTranslations('Moderation.Appeal');
  const id = useId();
  const hintId = useId();
  const errorId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-body-sm font-medium text-fg">
        {t('label')}
      </label>
      <p id={hintId} className="text-body-sm text-fg-secondary">
        {t('hint')}
      </p>
      <textarea
        id={id}
        value={value}
        disabled={disabled}
        maxLength={APPEAL_MESSAGE_MAX}
        placeholder={t('placeholder')}
        aria-invalid={isTooShort || undefined}
        aria-describedby={isTooShort ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => onChange(event.target.value)}
        className={cn(TEXTAREA, 'mt-1 h-[132px]', isTooShort && 'border-danger')}
      />
      <div className="flex items-start justify-between gap-3 text-body-sm">
        {isTooShort ? (
          <p id={errorId} role="alert" className="animate-fade-in text-danger-fg">
            {t('tooShort', { min: APPEAL_MESSAGE_MIN })}
          </p>
        ) : (
          <span />
        )}
        <span aria-hidden className="shrink-0 text-fg-tertiary tabular-nums">
          {t('count', { count: value.length, max: APPEAL_MESSAGE_MAX })}
        </span>
      </div>
    </div>
  );
}
