'use client';

import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { ResourceRow } from '../../api/contract';
import { KIND_LABELS, formatCount, formatDay, formatSize, scopeLabel } from '../../lib/format';
import {
  FileTypeIcon,
  PersonChip,
  ResourceStatusBadge,
  TeamChip,
  resourceHref,
} from '../resources-ui';

function ResourceCell({ row }: { row: ResourceRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <FileTypeIcon kind={row.kind} className="size-8" />
      <TwoLine
        primary={
          <Link
            href={resourceHref(row.id)}
            className="rounded-sm underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {row.title}
          </Link>
        }
        secondary={`${KIND_LABELS[row.kind]} · ${formatSize(row.sizeBytes)}`}
      />
    </div>
  );
}

/** "2 open" as a warning badge, or a quiet "None". */
export function OpenReports({ count }: { count: number }) {
  if (count === 0) return <span className="text-fg-tertiary">None</span>;
  return (
    <Badge tone="warning" showDot>
      {formatCount(count)} open
    </Badge>
  );
}

export const RESOURCE_COLUMNS: ReadonlyArray<Column<ResourceRow>> = [
  { key: 'resource', header: 'Resource', width: 300, cell: (r) => <ResourceCell row={r} /> },
  {
    key: 'scope',
    header: 'Exam or category',
    width: 170,
    cell: (r) => <span className="block truncate">{scopeLabel(r)}</span>,
  },
  {
    key: 'uploader',
    header: 'Added by',
    width: 180,
    cell: (r) => (r.uploader ? <PersonChip person={r.uploader} /> : <TeamChip />),
  },
  {
    key: 'downloads',
    header: 'Downloads',
    width: 120,
    cell: (r) => (
      <TwoLine
        primary={<span className="tabular-nums">{formatCount(r.downloadCount)}</span>}
        secondary={`${formatCount(r.uniqueDownloaders)} people`}
      />
    ),
  },
  {
    key: 'reports',
    header: 'Reports',
    width: 100,
    cell: (r) => <OpenReports count={r.openReports} />,
  },
  {
    key: 'status',
    header: 'Status',
    width: 100,
    cell: (r) => <ResourceStatusBadge status={r.status} />,
  },
  {
    key: 'added',
    header: 'Added',
    cell: (r) => <span className="whitespace-nowrap">{formatDay(r.createdAt)}</span>,
    hideOnPhone: true,
  },
];
