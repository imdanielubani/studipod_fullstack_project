'use client';

import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { GroupRow } from '../../api/contract';
import {
  NOT_SET,
  VISIBILITY_LABELS,
  formatCount,
  formatDay,
  formatMembers,
} from '../../lib/format';
import { GroupAvatar, GroupStatusBadge, groupHref } from '../groups-ui';

/** "2 open" as a warning badge, or a quiet "None". */
export function OpenReports({ count }: { count: number }) {
  if (count === 0) return <span className="text-fg-tertiary">None</span>;
  return (
    <Badge tone="warning" showDot>
      {formatCount(count)} open
    </Badge>
  );
}

function GroupCell({ group }: { group: GroupRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <GroupAvatar initials={group.initials} className="size-8 text-caption" />
      <TwoLine
        primary={
          <Link
            href={groupHref(group.id)}
            className="rounded-sm underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {group.name}
          </Link>
        }
        secondary={VISIBILITY_LABELS[group.visibility]}
      />
    </div>
  );
}

export const GROUP_COLUMNS: ReadonlyArray<Column<GroupRow>> = [
  {
    key: 'group',
    header: 'Group',
    width: 260,
    cell: (g) => <GroupCell group={g} />,
  },
  {
    key: 'exam',
    header: 'Exam',
    width: 150,
    cell: (g) =>
      g.exam ? (
        <span className="block truncate">{g.exam.name}</span>
      ) : (
        <span className="text-fg-tertiary">{NOT_SET}</span>
      ),
  },
  {
    key: 'owner',
    header: 'Group admin',
    width: 190,
    cell: (g) =>
      g.owner ? (
        <TwoLine primary={g.owner.fullName} secondary={g.owner.reference} />
      ) : (
        <span className="text-fg-tertiary">No group admin</span>
      ),
    cardCell: (g) =>
      g.owner ? (
        <span className="truncate">{g.owner.fullName}</span>
      ) : (
        <span className="text-fg-tertiary">No group admin</span>
      ),
  },
  {
    key: 'members',
    header: 'Members',
    width: 100,
    cell: (g) => <span className="whitespace-nowrap tabular-nums">{formatMembers(g)}</span>,
  },
  {
    key: 'reports',
    header: 'Open reports',
    width: 120,
    cell: (g) => <OpenReports count={g.openReportCount} />,
  },
  {
    key: 'status',
    header: 'Status',
    width: 120,
    cell: (g) => <GroupStatusBadge status={g.status} />,
  },
  {
    key: 'created',
    header: 'Created',
    cell: (g) => <span className="whitespace-nowrap">{formatDay(g.createdAt)}</span>,
    hideOnPhone: true,
  },
];
