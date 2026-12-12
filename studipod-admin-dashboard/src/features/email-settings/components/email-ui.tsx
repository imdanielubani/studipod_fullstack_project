'use client';

import {
  CloudOff,
  LoaderCircle,
  Monitor,
  ShieldAlert,
  Smartphone,
  TriangleAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties, type ReactNode } from 'react';

import {
  EmptyState,
  FULL_STATE_HEIGHT,
  SECTION_STATE_HEIGHT,
} from '@/components/shared/empty-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';

import type { RenderedEmail } from '../api/contract';
import { referenceOf, templateProblemOf } from '../lib/format';

const STAGGER_MS = 40;

/** Short fade and rise, staggered by `index`; reduced motion turns it off globally. */
export function enter(index = 0): { className: string; style: CSSProperties } {
  return {
    className:
      'animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-backwards animation-duration-300 ease-ui-out',
    style: { animationDelay: `${index * STAGGER_MS}ms` },
  };
}

/** White settings card with a title, an optional subtitle and an action on the right. */
export function SettingsCard({
  title,
  subtitle,
  action,
  children,
  index = 0,
  className,
  titleId,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  index?: number;
  className?: string;
  titleId?: string;
}) {
  const motion = enter(index);
  return (
    <section
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : title}
      style={motion.style}
      className={cn(
        'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm md:p-6',
        motion.className,
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={titleId} className="text-h4 font-semibold text-fg">
            {title}
          </h2>
          {subtitle ? <p className="text-body-sm text-fg-secondary">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A state card that fills the page's content area, its message centred. */
export const STATE_BOX = cn(
  'flex items-center justify-center rounded-xl border border-line bg-surface px-5 py-16 shadow-elevation-sm',
  FULL_STATE_HEIGHT,
);

/** The administrator can't see email settings (presentation only; the API checks too). */
export function NoEmailAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the emails.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/**
 * Something failed to load: say so, offer a retry, and quote the reference. On its own it
 * is a card filling the page's content area; inside a section's card (`placement="section"`)
 * it fills that section instead, without a second border.
 */
export function LoadErrorState({
  title,
  error,
  onRetry,
  isRetrying,
  placement = 'page',
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
  placement?: 'page' | 'section';
}) {
  const reference = referenceOf(error);
  return (
    <div
      className={
        placement === 'page'
          ? STATE_BOX
          : cn('flex items-center justify-center px-5 py-12', SECTION_STATE_HEIGHT)
      }
    >
      <EmptyState
        icon={CloudOff}
        tone="danger"
        title={title}
        description={
          reference
            ? `Nothing was changed. Try again. If it keeps happening, quote reference ${reference}.`
            : 'Nothing was changed. Try again. If it keeps happening, check the status page.'
        }
        actions={
          <Button
            variant="secondary"
            onClick={onRetry}
            isLoading={isRetrying}
            loadingLabel="Trying again…"
          >
            Try again
          </Button>
        }
      />
    </div>
  );
}

/** Confirms leaving a page with unsaved changes. */
export function LeaveDialog({
  open,
  onStay,
  onLeave,
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <DialogFrame
      open={open}
      onClose={onStay}
      icon={TriangleAlert}
      tone="warning"
      size="sm"
      title="Leave without saving?"
      description="Your changes on this page will be lost."
      footer={
        <>
          <Button variant="secondary" onClick={onStay}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={onLeave}>
            Leave without saving
          </Button>
        </>
      }
    />
  );
}

type PreviewWidth = 'desktop' | 'phone';
type PreviewView = 'email' | 'text';

function Toggle<K extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: K;
  onChange: (value: K) => void;
  options: ReadonlyArray<{ key: K; label: string; icon?: typeof Monitor }>;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-1 rounded-lg bg-subtle p-1">
      {options.map(({ key, label: optionLabel, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-body-sm font-medium transition-colors duration-150',
            'focus-visible:shadow-focus focus-visible:outline-none',
            value === key
              ? 'bg-surface text-fg shadow-elevation-xs'
              : 'text-fg-secondary hover:text-fg',
          )}
        >
          {Icon ? <Icon aria-hidden className="size-4" /> : null}
          {optionLabel}
        </button>
      ))}
    </div>
  );
}

/**
 * The rendered email in a sandboxed frame (no scripts, no access to the
 * dashboard), with its subject and inbox line, a desktop or phone width and a
 * plain-text view.
 */
export function EmailPreview({
  email,
  isLoading,
  isUpdating,
  error,
  isBlocked = false,
  onRetry,
}: {
  email: RenderedEmail | undefined;
  isLoading: boolean;
  isUpdating: boolean;
  error: unknown;
  /** The draft has a problem, so the preview waits until it is fixed. */
  isBlocked?: boolean;
  onRetry: () => void;
}) {
  const [width, setWidth] = useState<PreviewWidth>('desktop');
  const [view, setView] = useState<PreviewView>('email');
  const problem = isBlocked || templateProblemOf(error) !== null;

  return (
    <section
      aria-label="Preview"
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 shadow-elevation-sm md:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-h4 font-semibold text-fg">Preview</h2>
          <span aria-live="polite" className="text-caption text-fg-tertiary">
            {isUpdating ? (
              <span className="inline-flex items-center gap-1">
                <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
                Updating…
              </span>
            ) : null}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Toggle
            label="Preview format"
            value={view}
            onChange={setView}
            options={[
              { key: 'email', label: 'Email' },
              { key: 'text', label: 'Plain text' },
            ]}
          />
          {view === 'email' ? (
            <Toggle
              label="Preview width"
              value={width}
              onChange={setWidth}
              options={[
                { key: 'desktop', label: 'Desktop', icon: Monitor },
                { key: 'phone', label: 'Phone', icon: Smartphone },
              ]}
            />
          ) : null}
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3" aria-busy>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-[480px] w-full rounded-lg" />
        </div>
      ) : !email ? (
        <div className="flex min-h-[320px] items-center justify-center rounded-lg bg-canvas p-6">
          <EmptyState
            icon={problem ? TriangleAlert : CloudOff}
            tone={problem ? 'neutral' : 'danger'}
            title={problem ? 'Fix the highlighted field' : 'We couldn’t show the preview'}
            description={
              problem
                ? 'The preview updates once the wording can be saved.'
                : 'Try again. Your changes are still here.'
            }
            actions={
              problem ? undefined : (
                <Button variant="secondary" onClick={onRetry}>
                  Try again
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <dl className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-4 py-3">
            <div className="flex gap-2 text-body-md">
              <dt className="shrink-0 text-fg-tertiary">Subject</dt>
              <dd className="min-w-0 font-medium break-words text-fg">{email.subject}</dd>
            </div>
            <div className="flex gap-2 text-body-sm">
              <dt className="shrink-0 text-fg-tertiary">Inbox line</dt>
              <dd className="min-w-0 break-words text-fg-secondary">
                {email.previewText || 'None'}
              </dd>
            </div>
          </dl>
          {problem ? (
            <p role="status" className="text-warning-text text-body-sm">
              Showing the last version that worked. Fix the highlighted field to update it.
            </p>
          ) : null}
          {view === 'email' ? (
            <div className="flex justify-center overflow-hidden rounded-lg bg-canvas">
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={email.html}
                className={cn(
                  'h-[720px] border-0 bg-white transition-[width,opacity] duration-300 ease-ui-out',
                  width === 'desktop' ? 'w-full' : 'w-[390px] max-w-full',
                  isUpdating && 'opacity-70',
                )}
              />
            </div>
          ) : (
            <pre className="max-h-[720px] overflow-auto rounded-lg bg-canvas p-4 font-mono text-body-sm whitespace-pre-wrap text-fg">
              {email.text}
            </pre>
          )}
        </>
      )}
    </section>
  );
}
