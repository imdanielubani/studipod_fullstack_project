'use client';

import { CircleAlert, CircleCheck, Laptop, ShieldAlert } from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { usePermissionCatalogue } from '@/features/role-management/api/queries';
import { groupHeld } from '@/features/role-management/lib/catalogue';
import { cn } from '@/lib/utils';

import type { AdministratorDetail } from '../../api/contract';
import { formatAgo, formatDateTime, formatDay, inviteLine, lastSignIn } from '../../lib/format';
import { Fact, RoleBadges, SettingsCard, auditHref, roleHref } from '../team-ui';

const LINK =
  'text-body-sm font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none rounded-sm';

export function OverviewCard({ person, index }: { person: AdministratorDetail; index: number }) {
  return (
    <SettingsCard title="Overview" index={index}>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label="Work email">{person.email}</Fact>
        <Fact label="Job title">{person.jobTitle ?? 'Not set'}</Fact>
        <Fact label="Role">
          <RoleBadges roles={person.roles} />
        </Fact>
        <Fact label="Last sign-in">
          {person.lastSignInAt ? formatDateTime(person.lastSignInAt) : lastSignIn(person)}
        </Fact>
        <Fact label="Added">{formatDay(person.createdAt)}</Fact>
        <Fact label="Invited by">{person.invitedBy?.fullName ?? 'Not recorded'}</Fact>
        {person.invite ? <Fact label="Invitation">{inviteLine(person.invite)}</Fact> : null}
        {person.lastActiveAt ? (
          <Fact label="Last active">{formatAgo(person.lastActiveAt)}</Fact>
        ) : null}
      </dl>
    </SettingsCard>
  );
}

/** Their effective permissions, grouped by console module, with sensitive ones marked. */
export function PermissionsCard({ person, index }: { person: AdministratorDetail; index: number }) {
  const catalogue = usePermissionCatalogue();
  const role = person.roles[0];
  const groups = catalogue.data ? groupHeld(catalogue.data.groups, person.permissions) : [];
  return (
    <SettingsCard
      title="Permissions"
      subtitle={
        person.permissions.length === 0
          ? 'No permissions: they can’t open any page.'
          : `${person.permissions.length} from their role. Sensitive ones are marked.`
      }
      action={
        role ? (
          <Link href={roleHref(role.id)} className={LINK}>
            View role
          </Link>
        ) : null
      }
      index={index}
    >
      {catalogue.isPending ? (
        <div className="flex flex-col gap-2" aria-busy>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-4 w-full" />
          ))}
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {groups.map((group) => (
            <li key={group.key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <p className="text-overline font-semibold text-fg-tertiary uppercase">
                {group.label}
              </p>
              <ul className="flex flex-col gap-1.5">
                {group.permissions.map((permission) => (
                  <li key={permission.key} className="flex items-start gap-2 text-body-sm">
                    <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-icon-success" />
                    <span className="min-w-0 flex-1 text-fg">{permission.description}</span>
                    {permission.sensitive ? (
                      <Badge tone="warning" className="shrink-0">
                        Sensitive
                      </Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

export function SessionsCard({ person, index }: { person: AdministratorDetail; index: number }) {
  return (
    <SettingsCard
      title="Signed-in sessions"
      subtitle={
        person.sessions.length === 0
          ? 'Not signed in anywhere right now.'
          : `Signed in on ${person.sessions.length === 1 ? '1 device' : `${person.sessions.length} devices`}.`
      }
      index={index}
    >
      {person.sessions.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line">
          {person.sessions.map((session) => (
            <li key={session.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-lg bg-subtle"
              >
                <Laptop className="size-4 text-icon" />
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="text-body-md font-medium text-fg">
                  {session.device ?? 'Unknown device'}
                </span>
                <span className="text-caption text-fg-secondary">
                  {[session.location, session.ipAddress].filter(Boolean).join(' · ') ||
                    'Location unknown'}
                </span>
                <span className="text-caption text-fg-tertiary">
                  Last used {formatAgo(session.lastUsedAt)}, signed in{' '}
                  {formatDateTime(session.createdAt)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </SettingsCard>
  );
}

export function ActivityCard({
  person,
  index,
  canSeeAudit,
}: {
  person: AdministratorDetail;
  index: number;
  canSeeAudit: boolean;
}) {
  return (
    <SettingsCard
      title="Recent activity"
      subtitle="The last 10 things they did."
      action={
        canSeeAudit ? (
          <Link href={auditHref(person.id)} className={LINK}>
            See all
          </Link>
        ) : null
      }
      index={index}
    >
      {person.recentActivity.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">Nothing recorded yet.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {person.recentActivity.map((event) => {
            const failed = event.outcome === 'failure';
            const Icon = failed ? CircleAlert : CircleCheck;
            return (
              <li key={event.id} className="flex items-start gap-2.5">
                <Icon
                  aria-hidden
                  className={cn(
                    'mt-0.5 size-4 shrink-0',
                    failed ? 'text-icon-danger' : 'text-icon-success',
                  )}
                />
                <div className="flex min-w-0 flex-col">
                  <span className="text-body-sm text-fg">
                    {event.summary}
                    {failed ? <span className="sr-only"> (failed)</span> : null}
                  </span>
                  <span className="text-caption text-fg-tertiary">
                    {formatDateTime(event.createdAt)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SettingsCard>
  );
}

/** Why some actions aren't offered for this person. */
export function GuardNote({ person }: { person: AdministratorDetail }) {
  if (!person.isYou) return null;
  return (
    <p className="flex items-start gap-2 text-caption text-fg-secondary">
      <ShieldAlert aria-hidden className="mt-px size-3.5 shrink-0" />
      This is you. Another administrator has to change your role or access.
    </p>
  );
}
