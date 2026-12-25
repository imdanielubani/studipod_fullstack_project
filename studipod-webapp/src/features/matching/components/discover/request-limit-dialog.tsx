'use client';

import Link from 'next/link';
import { useFormatter, useTimeZone, useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import type { Allowance } from '../../api/contract';
import { dayPartsAt, numericDay } from '@/lib/utilities/date-preferences';

type RequestLimitDialogProps = {
  open: boolean;
  /** Nothing shows on a plan without a weekly limit (`limit` null). */
  allowance: Allowance;
  onClose: () => void;
};

/**
 * Weekly request limit reached (design "request limit reached (popup)"): what the free plan
 * allows, a full meter, what still works, and the way to Plus.
 */
export function RequestLimitDialog({ open, allowance, onClose }: RequestLimitDialogProps) {
  if (allowance.limit === null) return null;
  return (
    <LimitDialog
      open={open}
      allowance={{ ...allowance, limit: allowance.limit }}
      onClose={onClose}
    />
  );
}

function LimitDialog({
  open,
  allowance,
  onClose,
}: RequestLimitDialogProps & { allowance: { limit: number } }) {
  const t = useTranslations('Partners.limit');
  const format = useFormatter();
  const { limit, used } = allowance;
  const timeZone = useTimeZone();
  const resetDay =
    numericDay(dayPartsAt(new Date(allowance.resetsAt), timeZone), { withYear: false }) ??
    format.dateTime(new Date(allowance.resetsAt), {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });
  const titleId = useId();
  const bodyId = useId();
  const meterId = useId();
  const percent = Math.min(100, limit > 0 ? Math.round((used / limit) * 100) : 100);

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onClose}
      className="md:w-[460px]"
    >
      <span
        aria-hidden
        className="grid size-10 animate-pop place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="sparkle" size={20} />
      </span>
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body', { limit, resetDay })}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-caption">
          <span id={meterId} className="text-fg-secondary">
            {t('meter')}
          </span>
          <span className="font-medium text-fg">{t('meterValue', { used, limit })}</span>
        </div>
        <div
          role="meter"
          aria-labelledby={meterId}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={used}
          className="h-2 overflow-hidden rounded-full bg-subtle"
        >
          <span
            className="block h-full origin-left rounded-full bg-action-primary motion-safe:animate-[usage-grow_600ms_var(--motion-ease-out)_backwards]"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <p className="text-caption text-fg-tertiary">{t('still')}</p>
      <DialogActions>
        <Button variant="secondary" size="md" onClick={onClose} className="max-md:h-12">
          {t('notNow')}
        </Button>
        <Link
          href={SHELL_ROUTES.plans}
          data-autofocus
          className={cn(buttonVariants({ size: 'md' }), 'w-full max-md:h-12 md:w-auto')}
        >
          <ShellIcon name="sparkle" size={16} />
          {t('plans')}
        </Link>
      </DialogActions>
    </Dialog>
  );
}
