'use client';

import { ArrowRight, BellOff, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { enter as enterMotion } from '@/features/email-settings/components/email-ui';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import { NOTIFICATION_LIMITS, PUSH_SETTINGS } from '../api/contract';

export {
  enter,
  LeaveDialog,
  LoadErrorState,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';

export const NOTIFICATIONS_CRUMB = { label: 'Notifications', href: '/notifications' };
export const TEMPLATES_CRUMB = { label: 'Templates', href: '/notifications' };

export { channelFromUrl, editHref, templatesHref } from '../lib/routes';

/** The administrator can't see Notifications (presentation only; the API checks too). */
export function NoNotificationsAccess({ boxed = false }: { boxed?: boolean }) {
  return (
    <div
      className={cn(
        'flex min-h-[24rem] items-center justify-center px-5 py-16',
        boxed && 'rounded-xl border border-line bg-surface shadow-elevation-sm',
      )}
    >
      <EmptyState
        icon={BellOff}
        title="You don’t have access to this page"
        description="It needs the notifications.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** Reason text between the limits, or the message to show. */
export function reasonProblem(text: string, isRequired: boolean): string | null {
  const trimmed = text.trim();
  if (!trimmed) return isRequired ? 'Add a reason. It’s recorded in the audit log.' : null;
  if (trimmed.length < NOTIFICATION_LIMITS.reasonMin) return 'Add a few more words.';
  return null;
}

/** "Reason (required)" with "Recorded in the audit log." under it. */
export function ReasonField({
  value,
  onChange,
  error,
  isRequired = true,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  isRequired?: boolean;
  placeholder?: string;
}) {
  return (
    <TextAreaField
      label={isRequired ? 'Reason (required)' : 'Reason (optional)'}
      value={value}
      maxLength={NOTIFICATION_LIMITS.reason}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      error={error ?? undefined}
      helper="Recorded in the audit log."
      rows={3}
    />
  );
}

/** Label and value lines in a bordered box ("Sent · Today, 9:04 AM"). */
export function DetailList({
  rows,
  label,
}: {
  rows: ReadonlyArray<{ label: string; value: ReactNode }>;
  label: string;
}) {
  return (
    <dl aria-label={label} className="divide-y divide-line rounded-lg border border-line">
      {rows.map((row) => (
        <div key={row.label} className="flex items-start justify-between gap-4 px-3.5 py-2.5">
          <dt className="shrink-0 text-body-sm text-fg-secondary">{row.label}</dt>
          <dd className="min-w-0 text-right text-body-sm font-medium break-words text-fg">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** "Was → Now" lines for a publish or review popup. */
export function ChangeList({
  changes,
}: {
  changes: ReadonlyArray<{ label: string; from: string; to: string }>;
}) {
  return (
    <ul aria-label="Changes" className="divide-y divide-line rounded-lg border border-line">
      {changes.map((change) => (
        <li
          key={change.label}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5"
        >
          <span className="text-body-sm text-fg">{change.label}</span>
          <span className="flex min-w-0 items-center gap-2 text-caption">
            <span className="max-w-[10rem] truncate text-fg-tertiary line-through">
              {change.from}
            </span>
            <ArrowRight aria-hidden className="size-3.5 shrink-0 text-icon" />
            <span className="max-w-[12rem] truncate rounded-full bg-brand-soft px-2 py-0.5 font-medium text-link">
              {change.to}
            </span>
            <span className="sr-only">{`changes from ${change.from} to ${change.to}`}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The dark bar under an editor while there are unsaved changes: what changed, what to
 * fix, Discard and the main action. It rises in; reduced motion turns that off.
 */
export function ChangesBar({
  title,
  detail,
  onDiscard,
  actionLabel,
  onAction,
  isActionDisabled,
  isPending,
  pendingLabel,
}: {
  title: string;
  detail: string;
  onDiscard: () => void;
  actionLabel: string;
  onAction: () => void;
  isActionDisabled: boolean;
  isPending: boolean;
  pendingLabel: string;
}) {
  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="sticky bottom-4 z-10 mt-5 flex animate-in flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-sidebar px-5 py-3.5 shadow-elevation-lg duration-300 ease-ui-out fade-in-0 slide-in-from-bottom-2 md:px-6"
    >
      <TriangleAlert aria-hidden className="size-5 shrink-0 text-icon-warning" />
      <div className="flex min-w-0 flex-1 flex-col" aria-live="polite">
        <p className="text-body-md font-medium text-white">{title}</p>
        <p className="text-caption text-on-sidebar">{detail}</p>
      </div>
      <div className="flex gap-3 max-sm:w-full">
        <Button
          variant="secondary"
          onClick={onDiscard}
          disabled={isPending}
          className="max-sm:flex-1"
        >
          Discard
        </Button>
        <Button
          onClick={onAction}
          disabled={isActionDisabled}
          isLoading={isPending}
          loadingLabel={pendingLabel}
          className="max-sm:flex-1"
        >
          {actionLabel}
        </Button>
      </div>
    </div>
  );
}

/** A setting name in code style. */
function SettingName({ children }: { children: string }) {
  return (
    <code className="rounded bg-surface px-1 py-0.5 font-mono text-caption text-fg">
      {children}
    </code>
  );
}

/**
 * Shown while the API has no push keys: push messages are skipped (logged as not set up)
 * until the settings are added on the API and the worker and both are restarted.
 */
export function PushSetupWarning({ className }: { className?: string }) {
  const motion = enterMotion(0);
  const [publicKey, privateKey, subject] = PUSH_SETTINGS;
  return (
    <div style={motion.style} className={cn(motion.className, className)}>
      <Alert tone="warning" title="Push notifications aren’t set up">
        <div className="flex flex-col gap-2">
          <p>
            Push messages are skipped, and logged as not set up, until these settings are added on
            both the API and the worker: <SettingName>{publicKey}</SettingName>,{' '}
            <SettingName>{privateKey}</SettingName> and <SettingName>{subject}</SettingName> (for
            example <SettingName>mailto:support@studipod.com</SettingName>). Then restart both.
          </p>
          <p>The worker must be running for any push or email to be sent at all.</p>
        </div>
      </Alert>
    </div>
  );
}
