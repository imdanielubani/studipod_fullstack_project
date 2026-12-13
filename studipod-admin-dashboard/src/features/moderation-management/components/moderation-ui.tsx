'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type {
  AppealStatus,
  CaseStatus,
  Decision,
  ModerationPerson,
  Severity,
} from '../api/contract';
import { APPEAL_BADGES, SEVERITY_BADGES, STATUS_BADGES, decisionBadge } from '../lib/format';

export {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';

export const MODERATION_CRUMB = { label: 'Moderation', href: '/moderation' };

export const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;
export const caseHref = (id: string) => `/moderation/${encodeURIComponent(id)}` as Route;
export const groupHref = (id: string) => `/groups/${encodeURIComponent(id)}` as Route;

/** "Tunde Bakare" → "TB". */
export function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

/** The administrator can't see Moderation (presentation only; the API checks too). */
export function NoModerationAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the moderation.view permission. Ask a Super Admin if you need it."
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
  person,
  className,
}: {
  person: Pick<ModerationPerson, 'id' | 'fullName'>;
  className?: string;
}) {
  return (
    <Link
      href={userHref(person.id)}
      className={cn(
        'truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      {person.fullName}
    </Link>
  );
}

/** Avatar, name and a quiet second line ("usr_31f7c0a8"). */
export function PersonCell({
  person,
  secondary,
  link = false,
}: {
  person: ModerationPerson;
  secondary?: string;
  link?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar initials={initialsOf(person.fullName)} photoUrl={person.avatarUrl} />
      <div className="flex min-w-0 flex-col gap-0.5">
        {link ? (
          <PersonLink person={person} className="text-body-sm" />
        ) : (
          <span className="truncate text-body-sm font-medium text-fg">{person.fullName}</span>
        )}
        <span className="truncate text-caption text-fg-secondary">
          {secondary ?? person.shortId}
        </span>
      </div>
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, tone } = SEVERITY_BADGES[severity];
  return (
    <Badge tone={tone} showDot>
      {label}
    </Badge>
  );
}

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const { label, tone } = STATUS_BADGES[status];
  return (
    <Badge tone={tone} showDot>
      {label}
    </Badge>
  );
}

export function AppealBadge({ status }: { status: AppealStatus }) {
  const { label, tone } = APPEAL_BADGES[status];
  return (
    <Badge tone={tone} showDot>
      {label}
    </Badge>
  );
}

export function DecisionBadge({ decision }: { decision: Pick<Decision, 'kind' | 'days'> }) {
  const { label, tone } = decisionBadge(decision);
  return (
    <Badge tone={tone} showDot>
      {label}
    </Badge>
  );
}
