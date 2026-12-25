'use client';

import { useFormatter, useTimeZone, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { SupportTicketStatus } from '../../../api';
import { photoProblem } from '../../sections/profile-photo';
import { Pill } from '../../settings-ui';
import { formatClockAt } from '@/lib/utilities/clock';
import { dayPartsAt, numericDay } from '@/lib/utilities/date-preferences';

const STATUS_TONES = {
  open: 'brand',
  'awaiting-candidate': 'warning',
  resolved: 'success',
  closed: 'neutral',
} as const satisfies Record<SupportTicketStatus, Parameters<typeof Pill>[0]['tone']>;

/** "Waiting for support", "Support replied", "Resolved" or "Closed", in its colour. */
export function TicketStatus({ status }: { status: SupportTicketStatus }) {
  const t = useTranslations('Help.Tickets.status');
  return <Pill tone={STATUS_TONES[status]}>{t(status)}</Pill>;
}

/** "19 Dec 2026, 10:42 AM" (or "19/12/2026, 10:42") in the candidate's time zone and clock style. */
export function useTicketTime(): (iso: string) => string {
  const format = useFormatter();
  const timeZone = useTimeZone();
  return (iso) => {
    const at = new Date(iso);
    const day =
      numericDay(dayPartsAt(at, timeZone)) ?? format.dateTime(at, { dateStyle: 'medium' });
    return `${day}, ${formatClockAt(at, timeZone)}`;
  };
}

/** "19 Dec 2026" (or "19/12/2026"), for the last day a reply reopens a ticket. */
export function useTicketDate(): (iso: string) => string {
  const format = useFormatter();
  const timeZone = useTimeZone();
  return (iso) =>
    numericDay(dayPartsAt(new Date(iso), timeZone)) ??
    format.dateTime(new Date(iso), { dateStyle: 'medium' });
}

/** The small blue dot on a ticket with a reply the candidate hasn't read. */
export function UnreadDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('size-2 shrink-0 animate-pop rounded-full bg-action-primary', className)}
    />
  );
}

/**
 * "Attach a screenshot": one JPG or PNG up to 5 MB, with the same checks and words as the
 * Contact support form. Shows the chosen file with Remove.
 */
export function ScreenshotPicker({
  file,
  onChange,
  isDisabled,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  isDisabled: boolean;
}) {
  const t = useTranslations('Help.Contact');
  const inputRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<'type' | 'size' | null>(null);

  return (
    <div className="flex flex-col gap-2">
      {file ? (
        <div className="flex animate-enter items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-body-sm">
          <ShellIcon name="image" size={16} className="text-icon-strong" />
          <span className="min-w-0 flex-1 truncate text-fg">{file.name}</span>
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={isDisabled}
            aria-label={t('attachRemove', { name: file.name })}
            className="grid size-8 cursor-pointer place-items-center rounded-full text-icon hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="x" size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isDisabled}
          className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-3 text-body-sm font-medium text-fg-secondary transition-colors duration-150 ease-out hover:border-focus hover:text-link focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed"
        >
          <ShellIcon name="paperclip" size={16} />
          {t('attach')}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="ticket-screenshot-input"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = '';
          if (!chosen) return;
          const issue = photoProblem(chosen);
          setProblem(issue);
          if (!issue) onChange(chosen);
        }}
      />
      {problem ? (
        <FieldMessage>{problem === 'type' ? t('attachType') : t('attachSize')}</FieldMessage>
      ) : null}
    </div>
  );
}
