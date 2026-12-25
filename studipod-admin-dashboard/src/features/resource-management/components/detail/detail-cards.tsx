'use client';

import { CheckCircle2, Flag, UsersRound } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { ListError } from '@/features/user-management/components/list/list-states';
import { Facts } from '@/features/user-management/components/profile/profile-ui';

import type { ResourceDetail, ResourceReport } from '../../api/contract';
import { useDownloaders } from '../../api/queries';
import {
  FILE_TYPE_LABELS,
  REASON_LABELS,
  formatCount,
  formatDateTime,
  formatSize,
  plural,
  scopeLabel,
} from '../../lib/format';
import { PersonChip, ResourceStatusBadge, SettingsCard, TeamChip } from '../resources-ui';

/** Title, description, file and where candidates find it. */
export function OverviewCard({ resource, index }: { resource: ResourceDetail; index: number }) {
  return (
    <SettingsCard
      index={index}
      title="Overview"
      subtitle="As candidates see it in the Resource library."
    >
      {resource.description ? (
        <p className="rounded-lg bg-canvas px-3.5 py-2.5 text-body-sm break-words whitespace-pre-line text-fg">
          {resource.description}
        </p>
      ) : (
        <p className="text-body-sm text-fg-tertiary">No description.</p>
      )}
      <Facts
        rows={[
          { label: 'For', value: scopeLabel(resource) },
          {
            label: 'File',
            value: <span className="truncate">{resource.file.originalFileName}</span>,
          },
          { label: 'Type', value: FILE_TYPE_LABELS[resource.fileType] },
          { label: 'Size', value: formatSize(resource.sizeBytes) },
          { label: 'Status', value: <ResourceStatusBadge status={resource.status} /> },
          { label: 'Added', value: formatDateTime(resource.createdAt) },
          ...(resource.editedAt
            ? [{ label: 'Last edited', value: formatDateTime(resource.editedAt) }]
            : []),
        ]}
      />
    </SettingsCard>
  );
}

/** The candidate who uploaded it, or the StudiPod team. */
export function UploaderCard({ resource, index }: { resource: ResourceDetail; index: number }) {
  const card = resource.uploaderCard;
  return (
    <SettingsCard index={index} title="Added by">
      {card ? (
        <>
          <PersonChip person={card} />
          <Facts
            rows={[
              { label: 'Email', value: <span className="truncate">{card.email}</span> },
              { label: 'Account', value: card.status === 'active' ? 'Active' : card.status },
              { label: 'Resources added', value: formatCount(card.resourceCount) },
            ]}
          />
        </>
      ) : (
        <>
          <TeamChip />
          <p className="text-body-sm text-fg-secondary">
            {resource.addedBy
              ? `Added for the StudiPod team by ${resource.addedBy.fullName}.`
              : 'Added by the StudiPod team.'}
          </p>
        </>
      )}
    </SettingsCard>
  );
}

/** Everyone who downloaded it, with how often and when. */
export function DownloadersCard({ resource, index }: { resource: ResourceDetail; index: number }) {
  const [page, setPage] = useState(1);
  const query = useDownloaders(resource.id, page);
  const data = query.data;

  return (
    <SettingsCard
      index={index}
      title="Downloads"
      subtitle={`${plural(resource.downloadCount, 'download')} by ${plural(resource.uniqueDownloaders, 'candidate')}.`}
    >
      {query.isPending ? (
        <div className="flex flex-col gap-3" aria-busy>
          <p role="status" className="sr-only">
            Loading downloads…
          </p>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-9 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ListError
          title="We couldn’t load the downloads"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : data && data.items.length === 0 ? (
        <p className="flex items-center gap-2 text-body-sm text-fg-tertiary">
          <UsersRound aria-hidden className="size-4" />
          No candidate has downloaded it yet.
        </p>
      ) : data ? (
        <>
          <ul
            aria-label="Candidates who downloaded it"
            className="flex flex-col divide-y divide-line"
          >
            {data.items.map((item) => (
              <li
                key={item.user.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
              >
                <PersonChip person={item.user} />
                <span className="text-caption text-fg-secondary">
                  {plural(item.downloads, 'download')} · last{' '}
                  {formatDateTime(item.lastDownloadedAt)}
                </span>
              </li>
            ))}
          </ul>
          {data.totalPages > 1 ? (
            <Pagination
              page={data.page}
              pageCount={data.totalPages}
              onChange={setPage}
              summary={`${plural(data.total, 'candidate')} · ${plural(data.totalDownloads, 'download')}`}
              className="px-0 max-md:flex-col max-md:items-start"
            />
          ) : null}
        </>
      ) : null}
    </SettingsCard>
  );
}

function ReportItem({
  report,
  canManage,
  onResolve,
}: {
  report: ResourceReport;
  canManage: boolean;
  onResolve: (report: ResourceReport) => void;
}) {
  const isOpen = report.status === 'open';
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-body-sm font-medium text-fg">
          {REASON_LABELS[report.reason]}
          <Badge tone={isOpen ? 'warning' : 'neutral'} showDot>
            {isOpen ? 'Open' : 'Resolved'}
          </Badge>
        </span>
        <span className="text-caption text-fg-tertiary">{formatDateTime(report.createdAt)}</span>
      </div>
      <PersonChip person={report.reporter} />
      {report.details ? (
        <p className="text-body-sm break-words whitespace-pre-line text-fg-secondary">
          {report.details}
        </p>
      ) : null}
      {!isOpen ? (
        <p className="flex items-start gap-1.5 rounded-lg bg-canvas px-3 py-2 text-caption text-fg-secondary">
          <CheckCircle2 aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>
            Resolved{report.resolvedBy ? ` by ${report.resolvedBy.fullName}` : ''}
            {report.resolvedAt ? ` on ${formatDateTime(report.resolvedAt)}` : ''}
            {report.resolutionNote ? `: ${report.resolutionNote}` : '.'}
          </span>
        </p>
      ) : canManage ? (
        <Button variant="secondary" className="h-9 w-fit" onClick={() => onResolve(report)}>
          Resolve report
        </Button>
      ) : null}
    </li>
  );
}

/** What candidates reported about it, open first. */
export function ReportsCard({
  resource,
  index,
  canManage,
  onResolve,
}: {
  resource: ResourceDetail;
  index: number;
  canManage: boolean;
  onResolve: (report: ResourceReport) => void;
}) {
  const reports = [...resource.reports].sort(
    (a, b) =>
      Number(b.status === 'open') - Number(a.status === 'open') ||
      b.createdAt.localeCompare(a.createdAt),
  );
  return (
    <SettingsCard
      index={index}
      title="Reports"
      subtitle={
        resource.openReports > 0
          ? `${plural(resource.openReports, 'open report')}.`
          : 'No open reports.'
      }
    >
      {reports.length === 0 ? (
        <p className="flex items-center gap-2 text-body-sm text-fg-tertiary">
          <Flag aria-hidden className="size-4" />
          No one has reported it.
        </p>
      ) : (
        <ul aria-label="Reports about this resource" className="flex flex-col divide-y divide-line">
          {reports.map((report) => (
            <ReportItem
              key={report.id}
              report={report}
              canManage={canManage}
              onResolve={onResolve}
            />
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}
