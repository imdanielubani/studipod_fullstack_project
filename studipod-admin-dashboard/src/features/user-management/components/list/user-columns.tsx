'use client';

import { differenceInCalendarDays } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { CountryName } from '@/features/examination-management/components/shared/states';

import type { DeactivationRequest, Plan, UserRow, UserStatus } from '../../api/contract';
import {
  PLAN_LABELS,
  PLAN_TONES,
  STATUS_LABELS,
  STATUS_TONES,
  formatLastActive,
  plural,
} from '../../lib/format';

/** "Today", "Yesterday", "19 days ago" (when a request was sent). */
export function daysAgo(iso: string, now = new Date()): string {
  const days = differenceInCalendarDays(now, new Date(iso));
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export const profileHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;

export function PlanBadge({ plan }: { plan: Plan }) {
  return <Badge tone={PLAN_TONES[plan]}>{PLAN_LABELS[plan]}</Badge>;
}

export function StatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge tone={STATUS_TONES[status]} showDot>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** "11 days left": warning when 14 days or fewer are left, danger once it's due. */
export function AnswerByBadge({ request }: { request: DeactivationRequest }) {
  if (request.daysLeft <= 0) {
    return (
      <Badge tone="danger" showDot>
        Due today
      </Badge>
    );
  }
  return (
    <Badge tone={request.isUrgent ? 'warning' : 'neutral'} showDot>
      {plural(request.daysLeft, 'day')} left
    </Badge>
  );
}

/** Small avatar and the person's name over "usr_2f81c0aa · c•••@g•••.com". */
export function PersonCell({
  name,
  initials,
  photoUrl,
  reference,
  maskedEmail,
  href,
  onOpen,
}: {
  name: string;
  initials: string;
  photoUrl: string | null;
  reference: string;
  maskedEmail: string;
  /** The name links here (the profile). */
  href?: Route;
  /** Or the name is a button that opens a popup. */
  onOpen?: () => void;
}) {
  const nameClass =
    'rounded-sm text-left hover:underline focus-visible:shadow-focus focus-visible:outline-none';
  const label = href ? (
    <Link href={href} className={nameClass}>
      {name}
    </Link>
  ) : onOpen ? (
    <button type="button" onClick={onOpen} className={nameClass}>
      {name}
    </button>
  ) : (
    name
  );
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar initials={initials} photoUrl={photoUrl} className="size-6 text-[12px] leading-4" />
      <TwoLine primary={label} secondary={`${reference} · ${maskedEmail}`} />
    </div>
  );
}

export const USER_COLUMNS: ReadonlyArray<Column<UserRow>> = [
  {
    key: 'user',
    header: 'User',
    width: 290,
    cell: (u) => (
      <PersonCell
        name={u.name}
        initials={u.initials}
        photoUrl={u.photoUrl}
        reference={u.reference}
        maskedEmail={u.maskedEmail}
        href={profileHref(u.id)}
      />
    ),
  },
  {
    key: 'profession',
    header: 'Profession',
    width: 200,
    cell: (u) =>
      u.profession ? (
        <TwoLine primary={u.profession} secondary={u.educationLevel ?? undefined} />
      ) : (
        <span className="text-fg-tertiary">Not set yet</span>
      ),
    cardCell: (u) =>
      u.profession ? (
        <span className="flex flex-col items-end gap-0.5">
          <span className="font-medium">{u.profession}</span>
          {u.educationLevel ? (
            <span className="text-caption text-fg-secondary">{u.educationLevel}</span>
          ) : null}
        </span>
      ) : (
        <span className="text-fg-tertiary">Not set yet</span>
      ),
  },
  {
    key: 'country',
    header: 'Country',
    width: 120,
    cell: (u) =>
      u.country ? (
        <CountryName code={u.country.code} name={u.country.name} />
      ) : (
        <span className="text-fg-tertiary">Not set yet</span>
      ),
  },
  { key: 'plan', header: 'Plan', width: 90, cell: (u) => <PlanBadge plan={u.plan} /> },
  { key: 'status', header: 'Status', width: 196, cell: (u) => <StatusBadge status={u.status} /> },
  {
    key: 'last-active',
    header: 'Last active',
    cell: (u) => formatLastActive(u.lastActiveAt, u.isOnline),
  },
];

export function requestColumns(
  onOpen: (request: DeactivationRequest) => void,
): ReadonlyArray<Column<DeactivationRequest>> {
  return [
    {
      key: 'user',
      header: 'User',
      width: 290,
      cell: (r) => (
        <PersonCell
          name={r.name}
          initials={r.initials}
          photoUrl={r.photoUrl}
          reference={r.reference}
          maskedEmail={r.maskedEmail}
          onOpen={() => onOpen(r)}
        />
      ),
    },
    {
      key: 'reason',
      header: 'Why they’re leaving',
      width: 290,
      cell: (r) => <span className="block truncate">{r.reason}</span>,
    },
    { key: 'plan', header: 'Plan', width: 100, cell: (r) => <PlanBadge plan={r.plan} /> },
    { key: 'requested', header: 'Requested', width: 170, cell: (r) => daysAgo(r.requestedAt) },
    { key: 'answer-by', header: 'Answer by', cell: (r) => <AnswerByBadge request={r} /> },
  ];
}

/** The chevron at the end of a request row. */
export function RowChevron() {
  return <ChevronRight aria-hidden className="size-[18px] shrink-0 text-icon" />;
}
