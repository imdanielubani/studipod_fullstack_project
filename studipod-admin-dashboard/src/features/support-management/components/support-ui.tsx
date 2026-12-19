'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type { TicketPriority, TicketStatus } from '../api/contract';
import {
  PRIORITY_LABELS,
  PRIORITY_TONES,
  STATUS_LABELS,
  STATUS_TONES,
  initialsOf,
} from '../lib/format';

export { enter, LoadErrorState, SettingsCard, STATE_BOX };

export const SUPPORT_CRUMB = { label: 'Support', href: '/support' };
export const TICKETS_CRUMB = { label: 'Tickets', href: '/support' };

export const ticketHref = (id: string) => `/support/${encodeURIComponent(id)}` as Route;
export const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;
/** Administration pages (who holds the support role is managed there). */
export const ADMINISTRATORS_HREF = '/administrators' as Route;
export const ROLES_HREF = '/roles-permissions' as Route;

export function TicketStatusBadge({
  status,
  className,
}: {
  status: TicketStatus;
  className?: string;
}) {
  return (
    <Badge tone={STATUS_TONES[status]} showDot className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return <Badge tone={PRIORITY_TONES[priority]}>{PRIORITY_LABELS[priority]}</Badge>;
}

/** A person's photo over their initials (decorative: pair it with the full name). */
export function PersonAvatar({
  name,
  photoUrl,
  size = 'md',
  className,
}: {
  name: string;
  photoUrl: string | null;
  size?: 'md' | 'lg';
  className?: string;
}) {
  return (
    <Avatar initials={initialsOf(name)} photoUrl={photoUrl} size={size} className={className} />
  );
}

/** Photo and full name on one line ("Grace Okafor"), or a quiet "Unassigned". */
export function PersonLine({
  person,
  empty = 'Unassigned',
}: {
  person: { name: string; photoUrl: string | null } | null;
  empty?: string;
}) {
  if (!person) return <span className="text-fg-tertiary">{empty}</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar name={person.name} photoUrl={person.photoUrl} className="size-6 text-[10px]" />
      <span className="truncate">{person.name}</span>
    </span>
  );
}

export const TEXT_LINK =
  'rounded-sm underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/** The administrator can't see support (presentation only; the API checks too). */
export function NoSupportAccess({ permission = 'tickets.view' }: { permission?: string }) {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description={`It needs the ${permission} permission. Ask a Super Admin if you need it.`}
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** A small rounded box for facts and quiet notes inside cards. */
export const QUIET_BOX = cn('rounded-lg bg-canvas px-3.5 py-2.5 text-body-sm text-fg');
