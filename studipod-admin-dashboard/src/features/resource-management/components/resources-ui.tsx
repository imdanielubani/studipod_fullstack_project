'use client';

import { FileText, Presentation, ShieldAlert, type LucideIcon } from 'lucide-react';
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

import type { ResourceKind, ResourcePerson, ResourceStatus } from '../api/contract';
import { KIND_LABELS, STATUS_LABELS, STATUS_TONES, initialsOf } from '../lib/format';

export { enter, LoadErrorState, SettingsCard, STATE_BOX };

export const RESOURCES_CRUMB = { label: 'Resource library', href: '/resources' };
export const REPORTED_CRUMB = { label: 'Reported resources', href: '/resources/review' };

export const resourceHref = (id: string) => `/resources/${encodeURIComponent(id)}` as Route;
export const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;

const KIND_ICONS: Record<ResourceKind, LucideIcon> = {
  pdf: FileText,
  word: FileText,
  powerpoint: Presentation,
};

const KIND_STYLES: Record<ResourceKind, string> = {
  pdf: 'bg-danger-bg text-icon-danger',
  word: 'bg-info-bg text-icon-brand',
  powerpoint: 'bg-warning-bg text-icon-warning',
};

/** The file type icon: red for PDF, blue for Word, amber for PowerPoint. */
export function FileTypeIcon({ kind, className }: { kind: ResourceKind; className?: string }) {
  const Icon = KIND_ICONS[kind];
  return (
    <span
      role="img"
      aria-label={KIND_LABELS[kind]}
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-lg',
        KIND_STYLES[kind],
        className,
      )}
    >
      <Icon aria-hidden className="size-[18px]" />
    </span>
  );
}

export function ResourceStatusBadge({
  status,
  className,
}: {
  status: ResourceStatus;
  className?: string;
}) {
  return (
    <Badge tone={STATUS_TONES[status]} showDot className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** A candidate's photo (or initials) and full name, linking to their admin profile. */
export function PersonChip({ person, className }: { person: ResourcePerson; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <Avatar initials={initialsOf(person.fullName)} photoUrl={person.photoUrl} />
      <Link
        href={userHref(person.id)}
        className="truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {person.fullName}
      </Link>
    </span>
  );
}

/** The StudiPod team, for resources administrators added. */
export function TeamChip() {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar initials="SP" photoUrl={null} />
      <span className="truncate font-medium text-fg">StudiPod team</span>
    </span>
  );
}

/** The administrator can't see resources (presentation only; the API checks too). */
export function NoResourcesAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the resources.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}
