'use client';

import { Check, Copy, ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import type { UserRef } from '../api/contract';
import { ERASED_PERSON, initialsOf } from '../lib/format';

export { enter, LoadErrorState, SettingsCard, STATE_BOX };

const enc = encodeURIComponent;
export const BILLING_CRUMB = { label: 'Billing', href: '/billing' };
export const billingHref = (path = '') => `/billing${path}` as Route;
export const planHref = (id: string) => billingHref(`/plans/${enc(id)}`);
export const subscriptionHref = (id: string) => billingHref(`/subscriptions/${enc(id)}`);
export const paymentHref = (id: string) => billingHref(`/transactions/${enc(id)}`);
export const userHref = (id: string) => `/users/${enc(id)}` as Route;

/** No border on the brand header; the copy of the actions inside the page keeps it. */
export const HEADER_BUTTON = 'lg:border-transparent';

/** The administrator can't open Billing (presentation only; the API checks too). */
export function NoBillingAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the billing.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

export function StatusPill({
  status,
  className,
}: {
  status: { label: string; tone: BadgeTone };
  className?: string;
}) {
  return (
    <Badge tone={status.tone} showDot className={className}>
      {status.label}
    </Badge>
  );
}

/** A candidate's photo, full name and email, linking to their profile. */
export function PersonCell({
  user,
  showEmail = true,
  linked = true,
}: {
  user: UserRef;
  showEmail?: boolean;
  /** False inside rows that open something else on click. */
  linked?: boolean;
}) {
  if (!user) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <Avatar initials="?" photoUrl={null} />
        <span className="truncate text-fg-secondary">{ERASED_PERSON}</span>
      </span>
    );
  }
  const name = linked ? (
    <Link
      href={userHref(user.id)}
      className="truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {user.fullName}
    </Link>
  ) : (
    <span className="truncate font-medium text-fg">{user.fullName}</span>
  );
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar initials={initialsOf(user.fullName)} photoUrl={user.photoUrl} />
      <span className="flex min-w-0 flex-col gap-0.5 text-left">
        {name}
        {showEmail ? (
          <span className="truncate text-caption text-fg-secondary">{user.email}</span>
        ) : null}
      </span>
    </span>
  );
}

const COPIED_MS = 2000;

/** Copies a value (for example the webhook address) and says so. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      notify.warning({
        id: 'billing-copy',
        title: 'We couldn’t copy it',
        description: 'Select the text and copy it yourself.',
      });
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? `${label} copied` : label}
      className={cn(
        buttonVariants({ variant: 'secondary' }),
        'h-9 gap-1.5 px-3 transition-colors duration-150 ease-out',
      )}
    >
      {copied ? (
        <Check aria-hidden className="size-4 text-icon-success" />
      ) : (
        <Copy aria-hidden className="size-4" />
      )}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

/** Label and value rows inside a card. */
export function Facts({ rows }: { rows: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="flex flex-col gap-3">
      {rows.map((row) => (
        <div key={row.label} className="flex items-start justify-between gap-4">
          <dt className="shrink-0 text-body-sm text-fg-secondary">{row.label}</dt>
          <dd className="flex min-w-0 items-center justify-end gap-2 text-right text-body-sm font-medium break-words text-fg">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A quiet line inside a card when a list is empty. */
export function Quiet({ children }: { children: ReactNode }) {
  return <p className="text-body-sm text-fg-secondary">{children}</p>;
}

/** An external link (Stripe invoice or PDF), opened in a new tab. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded-sm text-body-sm font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Placeholder cards while a detail page loads. */
export function DetailSkeleton({ label }: { label: string }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]" aria-busy>
      <p role="status" className="sr-only">
        {label}
      </p>
      {[0, 1].map((column) => (
        <div key={column} className="flex flex-col gap-5">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
            >
              <Skeleton className="h-5 w-40" />
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-4 w-full" />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
