'use client';

import { PauseCircle, PlayCircle, SearchX, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { isApiError } from '@/services/http/api-error';

import {
  GROUPS_ERROR_CODES,
  type GroupAction,
  type GroupDetail,
  type GroupMember,
} from '../../api/contract';
import { useGroup } from '../../api/queries';
import {
  VISIBILITY_LABELS,
  actionsFor,
  formatCount,
  formatDay,
  formatMembers,
} from '../../lib/format';
import { useGroupPermissions } from '../../lib/permissions';
import { GroupActionDialog } from '../group-action-dialog';
import {
  GROUPS_CRUMB,
  GroupStatusBadge,
  LoadErrorState,
  NoGroupsAccess,
  STATE_BOX,
} from '../groups-ui';
import { HistoryCard, MembersCard, OverviewCard, ReportsCard } from './detail-sections';
import { GroupReportsCard } from './group-reports-card';

type Dialog = { action: GroupAction; member: GroupMember | null } | null;

/** No border on the brand header; the phone copy in the page keeps it. */
const HEADER_BUTTON = 'lg:border-transparent';
const BACK = { href: GROUPS_CRUMB.href, label: GROUPS_CRUMB.label };

const isNotFound = (error: unknown) =>
  isApiError(error) && (error.status === 404 || error.code === GROUPS_ERROR_CODES.notFound);

/** "PLAB 1 · Invite only". */
function headerLine(group: GroupDetail): string {
  return `${group.exam?.name ?? 'No exam'} · ${VISIBILITY_LABELS[group.visibility]}`;
}

/** Suspend or Restore, and Delete: only what the group's status allows. */
function statusActions(group: GroupDetail, open: (action: GroupAction) => void): ReactNode {
  const allowed = actionsFor(group.status);
  if (allowed.length === 0) return null;
  return (
    <>
      {allowed.includes('suspend') ? (
        <Button variant="secondary" className={HEADER_BUTTON} onClick={() => open('suspend')}>
          <PauseCircle aria-hidden className="size-4" />
          Suspend
        </Button>
      ) : null}
      {allowed.includes('restore') ? (
        <Button variant="secondary" className={HEADER_BUTTON} onClick={() => open('restore')}>
          <PlayCircle aria-hidden className="size-4" />
          Restore
        </Button>
      ) : null}
      {allowed.includes('delete') ? (
        <Button variant="danger" onClick={() => open('delete')}>
          <Trash2 aria-hidden className="size-4" />
          Delete
        </Button>
      ) : null}
    </>
  );
}

/**
 * Study groups › one group: overview, members with roles, reports about its chat, reports
 * about the group itself and its history. With groups.manage: suspend or restore, delete,
 * remove a member and change the owner, each with a reason, and resolve a report with a note.
 */
export function GroupDetailPage({ id }: { id: string }) {
  const { canView, canManage } = useGroupPermissions();
  const query = useGroup(id, canView);
  const group = query.data;
  const [dialog, setDialog] = useState<Dialog>(null);
  const open = (action: GroupAction, member: GroupMember | null = null) =>
    setDialog({ action, member });
  const actions = group && canManage ? statusActions(group, open) : null;
  const title = group?.name ?? 'Study group';

  return (
    <>
      <PageHeader
        title={title}
        badge={
          group ? <GroupStatusBadge status={group.status} className="max-md:hidden" /> : undefined
        }
        description={
          group ? headerLine(group) : query.isPending && canView ? 'Loading the group…' : undefined
        }
        breadcrumb={[GROUPS_CRUMB, { label: title }]}
        back={BACK}
        stats={
          group
            ? [
                { label: 'Members', value: formatMembers(group) },
                { label: 'Open reports', value: formatCount(group.openReportCount) },
                { label: 'Created', value: formatDay(group.createdAt) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={actions}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoGroupsAccess />
        ) : query.isPending ? (
          <DetailSkeleton />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this group"
                description="The link may be wrong. Deleted groups still open from the Deleted tab."
                actions={
                  <Link href="/groups" className={buttonVariants({ variant: 'secondary' })}>
                    Back to study groups
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this group"
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          )
        ) : (
          <GroupBody
            group={query.data}
            canManage={canManage}
            phoneActions={actions}
            onAction={open}
          />
        )}
      </PageContent>

      {group && dialog ? (
        <GroupActionDialog
          action={dialog.action}
          group={group}
          members={group.members}
          member={dialog.member}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}

function StatusNotice({ group, canManage }: { group: GroupDetail; canManage: boolean }) {
  if (group.status === 'suspended' && group.suspension) {
    const reason = group.suspension.reason ? `${group.suspension.reason} ` : '';
    return (
      <Alert tone="warning" title={`Suspended on ${formatDay(group.suspension.at)}`}>
        {reason}The chat is read only and the group is hidden from Discover until it’s restored.
      </Alert>
    );
  }
  if (group.status === 'deleted') {
    return (
      <Alert
        tone="info"
        title={group.deletedAt ? `Deleted on ${formatDay(group.deletedAt)}` : 'Deleted'}
      >
        Members no longer see the group or its chat. Its messages are kept for Moderation, and
        nothing here can be changed.
      </Alert>
    );
  }
  if (!canManage) {
    return (
      <Alert tone="info" title="You can view this group">
        Suspending, restoring, deleting, changing members and resolving reports need the
        groups.manage permission.
      </Alert>
    );
  }
  return null;
}

function GroupBody({
  group,
  canManage,
  phoneActions,
  onAction,
}: {
  group: GroupDetail;
  canManage: boolean;
  phoneActions: ReactNode;
  onAction: (action: GroupAction, member?: GroupMember | null) => void;
}) {
  const canChange = canManage && actionsFor(group.status).includes('removeMember');
  return (
    <div className="flex flex-col gap-5">
      {phoneActions ? (
        <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{phoneActions}</div>
      ) : null}
      <StatusNotice group={group} canManage={canManage} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <OverviewCard group={group} index={0} />
          <MembersCard
            group={group}
            index={1}
            canChange={canChange}
            onRemove={(member) => onAction('removeMember', member)}
            onMakeOwner={(member) => onAction('transfer', member)}
            onChangeOwner={() => onAction('transfer', null)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <ReportsCard group={group} index={1} />
          <GroupReportsCard group={group} index={2} canManage={canManage} />
          <HistoryCard group={group} index={3} />
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the group…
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
