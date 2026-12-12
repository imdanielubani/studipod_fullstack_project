'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type { AdminSession } from '../api/contract';
import { sessionBadge } from '../lib/format';

export {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';
export { NumberField } from '@/features/matching-management/components/matching-ui';

export const BOOKINGS_CRUMB = { label: 'Bookings', href: '/bookings' };

export const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;
export const sessionHref = (id: string) => `/bookings/${encodeURIComponent(id)}` as Route;

/** The administrator can't see bookings (presentation only; the API checks too). */
export function NoBookingsAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the bookings.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** A candidate's full name, linking to their admin profile. */
export function PersonLink({
  id,
  fullName,
  className,
}: {
  id: string;
  fullName: string;
  className?: string;
}) {
  return (
    <Link
      href={userHref(id)}
      className={cn(
        'truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      {fullName}
    </Link>
  );
}

export function SessionBadge({
  session,
}: {
  session: Pick<AdminSession, 'status' | 'phase' | 'pendingTime'>;
}) {
  const { label, tone } = sessionBadge(session);
  return (
    <Badge tone={tone} showDot>
      {label}
    </Badge>
  );
}

/** "Sarah Okafor with Chidi Nwosu", or "with 3 others" for bigger sessions. */
export function peopleLine(session: Pick<AdminSession, 'organiser' | 'participants'>): string {
  const others = session.participants.filter((p) => p.id !== session.organiser.id);
  if (others.length === 0) return session.organiser.fullName;
  if (others.length === 1) return `${session.organiser.fullName} with ${others[0]?.fullName}`;
  return `${session.organiser.fullName} with ${others.length} others`;
}
