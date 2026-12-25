'use client';

import { ChevronRight, FileText } from 'lucide-react';
import Link from 'next/link';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { cn } from '@/lib/utils';

import type { LegalSummary } from '../api/contract';
import { useLegalDocuments } from '../api/queries';
import { editedLine, formatDay } from '../lib/format';
import { useLegalPermissions } from '../lib/permissions';
import {
  ADMIN_SECURITY_CRUMB,
  enter,
  legalHref,
  LoadErrorState,
  NoLegalAccess,
  Placeholder,
  StatusBadge,
} from './legal-ui';

function publishedLine(row: LegalSummary): string {
  if (row.publishedVersion === null || row.publishedAt === null) return 'Not published yet';
  const by = row.publishedBy ? ` by ${row.publishedBy}` : '';
  return `Version ${row.publishedVersion}, published ${formatDay(row.publishedAt)}${by}`;
}

function DocumentRow({ row, index }: { row: LegalSummary; index: number }) {
  const motion = enter(index);
  return (
    <li style={motion.style} className={motion.className}>
      <Link
        href={legalHref(row.key)}
        className="group flex items-center gap-4 px-4 py-4 transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:px-5"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <FileText aria-hidden className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-6">
          <span className="flex min-w-0 flex-col gap-0.5 md:w-[38%]">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-body-md font-semibold text-fg">{row.title}</span>
              <StatusBadge row={row} />
            </span>
            <span className="text-body-sm text-fg-secondary">{publishedLine(row)}</span>
          </span>
          <span className="text-body-sm text-fg-secondary md:flex-1">{editedLine(row)}</span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-fg-tertiary transition-transform duration-150 ease-out group-hover:translate-x-0.5"
        />
      </Link>
    </li>
  );
}

/** Admin & Security › Legal documents: each document, what's published and who edited it. */
export function LegalListPage() {
  const { canView } = useLegalPermissions();
  const documents = useLegalDocuments();
  const unpublished = documents.data?.filter((row) => row.status === 'draft').length;

  return (
    <>
      <PageHeader
        title="Legal documents"
        description="The Terms, Privacy policy and other policies candidates read in the webapp. Edit a draft, then publish it with a code we email you."
        breadcrumb={[ADMIN_SECURITY_CRUMB, { label: 'Legal documents' }]}
        stats={
          documents.data
            ? [
                { label: 'Documents', value: String(documents.data.length) },
                { label: 'Unpublished changes', value: String(unpublished ?? 0) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoLegalAccess />
        ) : documents.isError ? (
          <LoadErrorState
            title="We couldn’t load the legal documents"
            error={documents.error}
            onRetry={() => void documents.refetch()}
            isRetrying={documents.isFetching}
          />
        ) : (
          <section
            aria-label="Legal documents"
            className="overflow-hidden rounded-xl border border-line bg-surface shadow-elevation-sm"
          >
            <ul className={cn('divide-y divide-line')} aria-busy={documents.isPending}>
              {documents.data
                ? documents.data.map((row, index) => (
                    <DocumentRow key={row.key} row={row} index={index} />
                  ))
                : Array.from({ length: 5 }, (_, index) => (
                    <li key={index} className="flex items-center gap-4 px-5 py-4">
                      <Placeholder className="size-10 rounded-lg" />
                      <div className="flex flex-1 flex-col gap-2">
                        <Placeholder className="h-4 w-48" />
                        <Placeholder className="h-3 w-72 max-w-full" />
                      </div>
                    </li>
                  ))}
            </ul>
          </section>
        )}
      </PageContent>
    </>
  );
}
