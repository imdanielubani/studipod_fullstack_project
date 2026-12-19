'use client';

import type { Column } from '@/features/examination-management/components/shared/data-list';

import type { AdministratorRow } from '../../api/contract';
import { formatDay, inviteLine, lastSignIn } from '../../lib/format';
import { AdministratorStatusBadge, PersonCell, RoleBadges } from '../team-ui';

/** Last sign-in, or for an invitation when it expires. */
function ActivityCell({ row }: { row: AdministratorRow }) {
  if (row.invite) {
    return (
      <span className={row.invite.expired ? 'text-danger-fg' : 'text-fg-secondary'}>
        {inviteLine(row.invite)}
      </span>
    );
  }
  return <span className="text-fg-secondary">{lastSignIn(row)}</span>;
}

export const ADMINISTRATOR_COLUMNS: ReadonlyArray<Column<AdministratorRow>> = [
  {
    key: 'person',
    header: 'Administrator',
    width: 330,
    cell: (row) => (
      <PersonCell
        id={row.id}
        fullName={row.fullName}
        initials={row.initials}
        photoUrl={row.photoUrl}
        email={row.email}
        isYou={row.isYou}
      />
    ),
  },
  {
    key: 'role',
    header: 'Role',
    width: 220,
    cell: (row) => <RoleBadges roles={row.roles} />,
  },
  {
    key: 'status',
    header: 'Status',
    width: 140,
    cell: (row) => <AdministratorStatusBadge status={row.status} />,
  },
  {
    key: 'activity',
    header: 'Last sign-in',
    width: 180,
    cardHeader: 'Last sign-in or invitation',
    cell: (row) => <ActivityCell row={row} />,
  },
  {
    key: 'added',
    header: 'Added',
    cell: (row) => <span className="text-fg-secondary">{formatDay(row.createdAt)}</span>,
    hideOnPhone: true,
  },
];
