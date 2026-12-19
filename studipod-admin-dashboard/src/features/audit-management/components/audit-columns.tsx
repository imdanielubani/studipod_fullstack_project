'use client';

import type { Column } from '@/features/examination-management/components/shared/data-list';

import type { AuditRow } from '../api/contract';
import { formatWhen } from '../lib/format';
import { AdministratorCell, AreaChip, OutcomeBadge, TargetLink } from './audit-ui';

/** Where it came from: "Lagos, NG · 102.89.34.12" over "Chrome on Windows". */
function Origin({ row }: { row: AuditRow }) {
  const place = [row.location, row.ipAddress].filter(Boolean).join(' · ');
  if (!place && !row.device) return <span className="text-fg-tertiary">Not recorded</span>;
  return (
    <span className="flex min-w-0 flex-col gap-0.5 max-lg:items-end">
      <span className="truncate">{place || 'Unknown place'}</span>
      {row.device ? (
        <span className="truncate text-caption text-fg-secondary">{row.device}</span>
      ) : null}
    </span>
  );
}

/**
 * The time opens the event, so the log works from the keyboard too. Tablets and phones
 * show the summary as the card title.
 */
export function auditColumns(onOpen: (row: AuditRow) => void): ReadonlyArray<Column<AuditRow>> {
  return [
    {
      key: 'time',
      header: 'Time',
      width: 140,
      cell: (row) => (
        <button
          type="button"
          onClick={() => onOpen(row)}
          aria-label={`${row.summary}, ${formatWhen(row.createdAt)}. Show details`}
          className="block w-full min-w-0 truncate rounded-sm text-left font-medium text-fg focus-visible:shadow-focus focus-visible:outline-none"
        >
          {formatWhen(row.createdAt)}
        </button>
      ),
      cardCell: (row) => (
        <button
          type="button"
          onClick={() => onOpen(row)}
          className="flex w-full min-w-0 flex-col gap-1 rounded-sm text-left focus-visible:shadow-focus focus-visible:outline-none"
        >
          <span className="text-body-sm font-medium text-fg">{row.summary}</span>
          <span className="flex flex-wrap items-center gap-2 text-caption text-fg-secondary">
            {formatWhen(row.createdAt)}
            <AreaChip label={row.areaLabel} />
          </span>
        </button>
      ),
    },
    {
      key: 'administrator',
      header: 'Administrator',
      width: 230,
      cell: (row) => <AdministratorCell row={row} />,
      cardCell: (row) => (
        <span className="truncate">{row.administrator?.fullName ?? row.email ?? 'None'}</span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      width: 290,
      cell: (row) => (
        <span className="flex min-w-0 flex-col items-start gap-1">
          <span className="line-clamp-2 text-body-sm text-fg">{row.summary}</span>
          <AreaChip label={row.areaLabel} />
        </span>
      ),
      hideInCard: true,
    },
    {
      key: 'target',
      header: 'Target',
      width: 150,
      cell: (row) => <TargetLink target={row.target} />,
    },
    {
      key: 'outcome',
      header: 'Outcome',
      width: 110,
      cell: (row) => <OutcomeBadge outcome={row.outcome} />,
    },
    {
      key: 'origin',
      header: 'From',
      cardHeader: 'From',
      cell: (row) => <Origin row={row} />,
      hideOnPhone: true,
    },
  ];
}
