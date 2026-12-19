'use client';

import {
  MailPlus,
  PauseCircle,
  PlayCircle,
  SearchX,
  ShieldCheck,
  UserMinus,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { ConfirmDialog } from '@/features/examination-management/components/shared/dialogs';
import { isApiError } from '@/services/http/api-error';

import { TEAM_ERROR_CODES, type AdministratorDetail } from '../../api/contract';
import { useAdministrator, useResendInvite, useRevokeInvite } from '../../api/queries';
import { teamProblem } from '../../lib/errors';
import { formatDay, inviteLine, roleNames } from '../../lib/format';
import { useTeamPermissions } from '../../lib/permissions';
import {
  ADMINS_CRUMB,
  AdministratorStatusBadge,
  LoadErrorState,
  NoTeamAccess,
  STATE_BOX,
} from '../team-ui';
import { AdministratorActionDialog, type AdministratorAction } from './administrator-action-dialog';
import {
  ActivityCard,
  GuardNote,
  OverviewCard,
  PermissionsCard,
  SessionsCard,
} from './detail-sections';

/** No border on the brand header; the phone copy in the page keeps it. */
const HEADER_BUTTON = 'lg:border-transparent';
const BACK = { href: ADMINS_CRUMB.href, label: ADMINS_CRUMB.label };

const isNotFound = (error: unknown) =>
  isApiError(error) && (error.status === 404 || error.code === TEAM_ERROR_CODES.notFound);

/**
 * Admin users › one administrator: who they are, their role and permissions, where they
 * are signed in and what they did lately. With admins.manage (and only what `can` allows):
 * change role, suspend, reactivate, remove, and resend or revoke an invitation.
 */
export function AdministratorDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const { canView, canManage, canSeeAudit } = useTeamPermissions();
  const query = useAdministrator(id, canView);
  const person = query.data;
  const [dialog, setDialog] = useState<AdministratorAction | 'revoke' | null>(null);
  const resend = useResendInvite();
  const revoke = useRevokeInvite();
  const title = person?.fullName ?? 'Administrator';
  const leave = () => router.push(ADMINS_CRUMB.href as '/administrators');

  const resendInvite = () =>
    resend.mutate(id, {
      onSuccess: (next) =>
        notify.success({
          id: 'team-invite-resent',
          title: `New invitation sent to ${next.fullName}`,
          description: 'The earlier link no longer works.',
        }),
      onError: (error) => {
        const problem = teamProblem(error);
        if (problem) {
          notify.warning({ id: 'team-problem', title: 'This can’t be done', description: problem });
          return;
        }
        notifyRequestFailure(error);
      },
    });

  const actions =
    person && canManage ? actionButtons(person, setDialog, resendInvite, resend.isPending) : null;

  return (
    <>
      <PageHeader
        title={title}
        badge={
          person ? (
            <AdministratorStatusBadge status={person.status} className="max-md:hidden" />
          ) : undefined
        }
        description={
          person
            ? [roleNames(person), person.jobTitle].filter(Boolean).join(' · ')
            : query.isPending && canView
              ? 'Loading…'
              : undefined
        }
        breadcrumb={[{ label: 'Admin & Security' }, ADMINS_CRUMB, { label: title }]}
        back={BACK}
        stats={
          person
            ? [
                { label: 'Permissions', value: String(person.permissions.length) },
                { label: 'Sessions', value: String(person.sessions.length) },
                { label: 'Added', value: formatDay(person.createdAt) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={actions}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoTeamAccess />
        ) : query.isPending ? (
          <DetailSkeleton />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this administrator"
                description="They may have been removed, or their invitation was revoked."
                actions={
                  <Link href="/administrators" className={buttonVariants({ variant: 'secondary' })}>
                    Back to admin users
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this administrator"
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          )
        ) : (
          <DetailBody person={query.data} phoneActions={actions} canSeeAudit={canSeeAudit} />
        )}
      </PageContent>

      {person && dialog && dialog !== 'revoke' ? (
        <AdministratorActionDialog
          action={dialog}
          person={person}
          onClose={() => setDialog(null)}
          onDone={dialog === 'remove' ? leave : undefined}
        />
      ) : null}
      {person && dialog === 'revoke' ? (
        <ConfirmDialog
          open
          onClose={() => setDialog(null)}
          onConfirm={() =>
            revoke.mutate(person.id, {
              onSuccess: () => {
                notify.success({
                  id: 'team-invite-revoked',
                  title: `${person.fullName}’s invitation was revoked`,
                  description: 'Their link no longer works.',
                });
                setDialog(null);
                leave();
              },
              onError: (error) => {
                setDialog(null);
                const problem = teamProblem(error);
                if (problem) {
                  notify.warning({
                    id: 'team-problem',
                    title: 'This can’t be done',
                    description: problem,
                  });
                  return;
                }
                notifyRequestFailure(error);
              },
            })
          }
          isPending={revoke.isPending}
          icon={UserX}
          tone="danger"
          title={`Revoke ${person.fullName}’s invitation?`}
          description="Their link stops working and they won’t appear in Admin users. You can invite them again later."
          confirmLabel="Revoke invitation"
          pendingLabel="Revoking…"
          isDestructive
        />
      ) : null}
    </>
  );
}

function actionButtons(
  person: AdministratorDetail,
  open: (action: AdministratorAction | 'revoke') => void,
  resendInvite: () => void,
  isResending: boolean,
): ReactNode {
  const { can } = person;
  const buttons: ReactNode[] = [];
  if (can.resendInvite) {
    buttons.push(
      <Button
        key="resend"
        variant="secondary"
        className={HEADER_BUTTON}
        onClick={resendInvite}
        isLoading={isResending}
        loadingLabel="Sending…"
      >
        <MailPlus aria-hidden className="size-4" />
        Resend invitation
      </Button>,
    );
  }
  if (can.changeRole) {
    buttons.push(
      <Button
        key="role"
        variant="secondary"
        className={HEADER_BUTTON}
        onClick={() => open('changeRole')}
      >
        <ShieldCheck aria-hidden className="size-4" />
        Change role
      </Button>,
    );
  }
  if (can.reactivate) {
    buttons.push(
      <Button
        key="reactivate"
        variant="secondary"
        className={HEADER_BUTTON}
        onClick={() => open('reactivate')}
      >
        <PlayCircle aria-hidden className="size-4" />
        Reactivate
      </Button>,
    );
  }
  if (can.suspend) {
    buttons.push(
      <Button
        key="suspend"
        variant="secondary"
        className={HEADER_BUTTON}
        onClick={() => open('suspend')}
      >
        <PauseCircle aria-hidden className="size-4" />
        Suspend
      </Button>,
    );
  }
  if (can.revokeInvite) {
    buttons.push(
      <Button key="revoke" variant="danger" onClick={() => open('revoke')}>
        <UserX aria-hidden className="size-4" />
        Revoke invitation
      </Button>,
    );
  }
  if (can.remove) {
    buttons.push(
      <Button key="remove" variant="danger" onClick={() => open('remove')}>
        <UserMinus aria-hidden className="size-4" />
        Remove
      </Button>,
    );
  }
  return buttons.length > 0 ? <>{buttons}</> : null;
}

function StatusNotice({ person }: { person: AdministratorDetail }) {
  if (person.status === 'suspended') {
    return (
      <Alert
        tone="warning"
        title={person.suspendedAt ? `Suspended on ${formatDay(person.suspendedAt)}` : 'Suspended'}
      >
        {person.suspendedReason ? `${person.suspendedReason} ` : ''}They can’t sign in until someone
        reactivates them.
      </Alert>
    );
  }
  if (person.status === 'invited' && person.invite) {
    return (
      <Alert tone={person.invite.expired ? 'warning' : 'info'} title="Invitation not accepted yet">
        {inviteLine(person.invite)}. They join once they set their password from the email link.
      </Alert>
    );
  }
  if (person.status === 'no_role') {
    return (
      <Alert tone="warning" title={person.accessRequested ? 'Asked for access' : 'No role'}>
        They can sign in but can’t open the console until they get a role.
      </Alert>
    );
  }
  return null;
}

function DetailBody({
  person,
  phoneActions,
  canSeeAudit,
}: {
  person: AdministratorDetail;
  phoneActions: ReactNode;
  canSeeAudit: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3 lg:hidden">
        <Avatar initials={person.initials} photoUrl={person.photoUrl} size="lg" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-body-md font-semibold text-fg">{person.fullName}</span>
          <AdministratorStatusBadge status={person.status} className="w-fit" />
        </div>
      </div>
      {phoneActions ? (
        <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{phoneActions}</div>
      ) : null}
      <GuardNote person={person} />
      <StatusNotice person={person} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <OverviewCard person={person} index={0} />
          <PermissionsCard person={person} index={1} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <SessionsCard person={person} index={1} />
          <ActivityCard person={person} index={2} canSeeAudit={canSeeAudit} />
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the administrator…
      </p>
      {[0, 1].map((column) => (
        <div key={column} className="flex flex-col gap-5">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
            >
              <Skeleton className="h-5 w-40" />
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-4 w-full" />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
