'use client';

import { Headset, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  usePage,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import type { SupportAgent } from '../../api/contract';
import { useSupportAgents } from '../../api/queries';
import { formatAgo, formatCount, plural } from '../../lib/format';
import { useSupportPermissions } from '../../lib/permissions';
import { useNow } from '../../lib/use-now';
import {
  ADMINISTRATORS_HREF,
  NoSupportAccess,
  PersonAvatar,
  ROLES_HREF,
  SUPPORT_CRUMB,
} from '../support-ui';

/** Open tickets against capacity ("5 of 8"), with a bar; over capacity in red. */
export function LoadMeter({ open, capacity }: { open: number; capacity: number }) {
  const share = Math.min(1, open / capacity);
  const tone = open > capacity ? 'bg-danger' : open >= capacity ? 'bg-warning' : 'bg-brand';
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-subtle"
      >
        <span
          className={cn(
            'absolute inset-y-0 left-0 origin-left rounded-full transition-transform duration-200 ease-ui-out',
            tone,
          )}
          style={{ width: '100%', transform: `scaleX(${share})` }}
        />
      </span>
      <span className="text-body-sm whitespace-nowrap tabular-nums">
        {formatCount(open)} of {formatCount(capacity)}
      </span>
    </div>
  );
}

function agentColumns(capacity: number, now: Date): ReadonlyArray<Column<SupportAgent>> {
  return [
    {
      key: 'agent',
      header: 'Agent',
      width: 260,
      cell: (a) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={a.name} photoUrl={a.photoUrl} />
          <TwoLine
            primary={
              <span className="flex items-center gap-2">
                <span className="truncate">{a.name}</span>
                {a.isYou ? <Badge tone="brand">You</Badge> : null}
              </span>
            }
            secondary={a.email}
          />
        </div>
      ),
      cardCell: (a) => (a.isYou ? `${a.name} (you)` : a.name),
    },
    {
      key: 'role',
      header: 'Job title and roles',
      cardHeader: 'Role',
      width: 200,
      cell: (a) => (
        <TwoLine
          primary={a.jobTitle ?? 'No job title'}
          secondary={a.roles.join(', ') || 'No role'}
        />
      ),
      cardCell: (a) => [a.jobTitle, a.roles.join(', ')].filter(Boolean).join(' · ') || 'No role',
    },
    {
      key: 'load',
      header: 'Load',
      width: 150,
      cell: (a) => <LoadMeter open={a.open} capacity={capacity} />,
    },
    {
      key: 'pending',
      header: 'Pending on candidate',
      cardHeader: 'Pending',
      width: 150,
      cell: (a) => <span className="tabular-nums">{formatCount(a.awaitingCandidate)}</span>,
      hideOnPhone: true,
    },
    {
      key: 'resolved',
      header: 'Resolved, 7 days',
      width: 130,
      cell: (a) => <span className="tabular-nums">{formatCount(a.resolvedLast7Days)}</span>,
      hideOnPhone: true,
    },
    {
      key: 'active',
      header: 'Last active',
      cell: (a) =>
        a.lastActiveAt ? (
          <span className="whitespace-nowrap">{formatAgo(a.lastActiveAt, now)}</span>
        ) : (
          <span className="text-fg-tertiary">Not yet</span>
        ),
    },
  ];
}

/** Support › Support agents: who can answer tickets and how loaded they are (read only). */
export function AgentsPage() {
  const { canView, canAssign } = useSupportPermissions();
  const allowed = canView && canAssign;
  const agents = useSupportAgents(allowed);
  const data = agents.data;
  const now = useNow();
  const items = data?.items ?? [];
  const pager = usePage(items, String(items.length));
  const columns = agentColumns(data?.capacity ?? 8, now);
  const openTotal = items.reduce((sum, agent) => sum + agent.open, 0);

  return (
    <>
      <PageHeader
        title="Support agents"
        description="Everyone who can answer tickets, with what they hold now. Each agent should hold up to 8 open tickets."
        breadcrumb={[SUPPORT_CRUMB, { label: 'Support agents' }]}
        stats={
          data
            ? [
                { label: 'Agents', value: formatCount(items.length) },
                { label: 'Open, assigned', value: formatCount(openTotal) },
                { label: 'Unassigned', value: formatCount(data.unassigned) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">
        {!allowed ? (
          <NoSupportAccess permission={canView ? 'tickets.assign' : 'tickets.view'} />
        ) : (
          <div className="flex flex-col gap-5">
            <ManageNote />
            <ContentCard className="overflow-hidden shadow-elevation-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <h2 className="text-h4 font-semibold text-fg">Agents</h2>
                {data ? (
                  <Badge tone={data.unassigned > 0 ? 'warning' : 'success'} showDot>
                    {data.unassigned > 0
                      ? `${plural(data.unassigned, 'ticket')} unassigned`
                      : 'Every ticket has an agent'}
                  </Badge>
                ) : null}
              </div>
              {agents.isPending ? (
                <ListSkeleton columns={columns} rows={3} label="Loading support agents…" />
              ) : (
                <>
                  <DataList
                    label="Support agents"
                    columns={columns}
                    rows={pager.rows}
                    rowKey={(agent) => agent.id}
                    empty={
                      agents.isError ? (
                        <ListError
                          title="We couldn’t load support agents"
                          error={agents.error}
                          onRetry={() => void agents.refetch()}
                          isRetrying={agents.isFetching}
                        />
                      ) : (
                        <ListState
                          icon={Headset}
                          tone="brand"
                          title="No support agents yet"
                          description="Give an administrator a role with the tickets.reply permission and they show here."
                        />
                      )
                    }
                  />
                  {items.length > 0 ? (
                    <Pagination
                      page={pager.page}
                      pageCount={pager.pageCount}
                      onChange={pager.setPage}
                      summary={
                        pager.from === 1 && pager.to === items.length
                          ? `Showing ${plural(items.length, 'agent')}`
                          : `Showing ${pager.from}–${pager.to} of ${plural(items.length, 'agent')}`
                      }
                      className="max-md:flex-col max-md:items-start"
                    />
                  ) : null}
                </>
              )}
            </ContentCard>
          </div>
        )}
      </PageContent>
    </>
  );
}

/** Who is a support agent is decided by their role on the Administration pages. */
function ManageNote() {
  const { canManageAdmins } = useSupportPermissions();
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm motion-safe:animate-in motion-safe:animation-duration-200 motion-safe:slide-in-from-bottom-1 md:flex-row md:items-center md:justify-between">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-icon-brand">
          <ShieldCheck aria-hidden className="size-4" />
        </span>
        <div className="flex flex-col gap-0.5">
          <p className="text-body-sm font-semibold text-fg">Adding or removing an agent</p>
          <p className="text-body-sm text-fg-secondary">
            Agents are administrators whose role includes tickets.reply. Change their role on the
            Admin users page.
          </p>
        </div>
      </div>
      {canManageAdmins ? (
        <div className="flex flex-wrap gap-2 max-md:[&>*]:flex-1">
          <Link href={ADMINISTRATORS_HREF} className={buttonVariants({ variant: 'secondary' })}>
            Admin users
          </Link>
          <Link href={ROLES_HREF} className={buttonVariants({ variant: 'ghost' })}>
            Roles and permissions
          </Link>
        </div>
      ) : null}
    </div>
  );
}
