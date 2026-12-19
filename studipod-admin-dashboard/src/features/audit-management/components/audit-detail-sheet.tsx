'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import type { AuditRow } from '../api/contract';
import { useAuditEvent } from '../api/queries';
import { describeValue, formatExact, labelOfKey } from '../lib/format';
import { AdministratorCell, AreaChip, OutcomeBadge, TargetLink } from './audit-ui';

type Line = { label: string; value: ReactNode };

function Section({ title, lines }: { title: string; lines: ReadonlyArray<Line> }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-overline font-semibold text-fg-secondary uppercase">{title}</h3>
      <dl className="flex flex-col divide-y divide-line rounded-lg border border-line">
        {lines.map((line) => (
          <div
            key={line.label}
            className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-start sm:gap-4"
          >
            <dt className="shrink-0 text-caption text-fg-tertiary sm:w-[130px] sm:pt-px">
              {line.label}
            </dt>
            <dd className="min-w-0 flex-1 text-body-sm break-words text-fg">{line.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const quiet = (value: string | null, fallback = 'Not recorded') =>
  value ?? <span className="text-fg-tertiary">{fallback}</span>;

/** The event's details: every key and value, nested ones as formatted JSON. */
function MetadataLines({ metadata }: { metadata: Record<string, unknown> | null }) {
  const entries = metadata ? Object.entries(metadata) : [];
  if (entries.length === 0) {
    return (
      <Section title="Details" lines={[{ label: 'Details', value: quiet(null, 'None kept') }]} />
    );
  }
  return (
    <Section
      title="Details"
      lines={entries.map(([key, value]) => {
        const shown = describeValue(value);
        return {
          label: labelOfKey(key),
          value:
            shown.kind === 'json' ? (
              <pre className="overflow-x-auto rounded-md bg-canvas p-2 font-mono text-caption whitespace-pre text-fg">
                {shown.text}
              </pre>
            ) : (
              shown.text
            ),
        };
      })}
    />
  );
}

/**
 * One audit event: a side sheet on tablets and desktops, a bottom sheet on phones. The list
 * row shows straight away; the user agent, request id and details follow when they load.
 */
export function AuditDetailSheet({
  row,
  onClose,
  onShowAdministrator,
}: {
  row: AuditRow;
  onClose: () => void;
  /** Narrows the log to this administrator's events. */
  onShowAdministrator: (administratorId: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const detail = useAuditEvent(row.id);
  const event = detail.data;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    headingRef.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(cancel) => {
        cancel.preventDefault();
        onClose();
      }}
      onClick={(click) => {
        // A click on the backdrop lands on the dialog element itself.
        if (click.target === click.currentTarget) onClose();
      }}
      className={cn(
        'fixed m-0 flex max-h-none max-w-none flex-col bg-surface p-0 shadow-elevation-xl backdrop:bg-overlay',
        // Phones: a bottom sheet. Tablets and desktops: a sheet on the right.
        'inset-x-0 top-auto bottom-0 h-auto max-h-[88dvh] w-full rounded-t-xl',
        'md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:max-h-dvh md:w-[460px] md:rounded-none md:rounded-l-xl',
        'open:animate-in open:ease-ui-out open:animation-duration-200 open:slide-in-from-bottom-8 md:open:slide-in-from-right-8',
      )}
    >
      <span
        aria-hidden
        className="mx-auto mt-2 block h-1 w-9 rounded-full bg-line-strong md:hidden"
      />
      <header className="flex items-start gap-3 border-b border-line px-5 pt-4 pb-4 md:pt-6">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2
            ref={headingRef}
            id={titleId}
            tabIndex={-1}
            className="text-h4 font-semibold text-fg outline-none"
          >
            {row.summary}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <OutcomeBadge outcome={row.outcome} />
            <AreaChip label={row.areaLabel} />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid size-9 shrink-0 place-items-center rounded-md text-icon transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <Section
          title="What happened"
          lines={[
            { label: 'When', value: formatExact(row.createdAt) },
            {
              label: 'Action',
              value: <code className="font-mono text-caption">{row.action}</code>,
            },
            { label: 'Target', value: <TargetLink target={row.target} /> },
          ]}
        />
        <Section
          title="Who"
          lines={[
            { label: 'Administrator', value: <AdministratorCell row={row} /> },
            ...(row.email && row.email !== row.administrator?.email
              ? [{ label: 'Email entered', value: row.email }]
              : []),
          ]}
        />
        {row.administrator ? (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => onShowAdministrator(row.administrator?.id ?? '')}
          >
            {`Show only ${row.administrator.fullName}’s events`}
          </Button>
        ) : null}
        <Section
          title="Where from"
          lines={[
            { label: 'IP address', value: quiet(row.ipAddress) },
            { label: 'Location', value: quiet(row.location) },
            { label: 'Device', value: quiet(row.device) },
            {
              label: 'Browser details',
              value: event ? (
                quiet(event.userAgent)
              ) : (
                <Skeleton className="h-3 w-40 rounded-full" />
              ),
            },
          ]}
        />

        {detail.isError ? (
          <Alert tone="error" title="We couldn’t load the details of this event">
            <span className="flex flex-col items-start gap-2">
              Check your connection and try again.
              <Button
                variant="secondary"
                onClick={() => void detail.refetch()}
                isLoading={detail.isFetching}
                loadingLabel="Trying again…"
              >
                Try again
              </Button>
            </span>
          </Alert>
        ) : event ? (
          <>
            <MetadataLines metadata={event.metadata} />
            <Section
              title="Reference"
              lines={[
                {
                  label: 'Event ID',
                  value: <code className="font-mono text-caption">{event.id}</code>,
                },
                {
                  label: 'Request ID',
                  value: event.requestId ? (
                    <code className="font-mono text-caption">{event.requestId}</code>
                  ) : (
                    quiet(null)
                  ),
                },
              ]}
            />
          </>
        ) : (
          <div role="status" aria-label="Loading the details…" className="flex flex-col gap-2">
            <Skeleton className="h-3 w-24 rounded-full" />
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
        )}
      </div>
    </dialog>
  );
}
