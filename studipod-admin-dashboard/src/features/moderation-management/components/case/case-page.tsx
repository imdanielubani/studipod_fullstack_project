'use client';

import { ArrowUpRight, CornerUpLeft, SearchX, UserCheck, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';

import type { CaseDetail } from '../../api/contract';
import { useCase } from '../../api/queries';
import { SEVERITY_BADGES, caseTitle, formatWhen, isNotFound } from '../../lib/format';
import { useModerationPermissions } from '../../lib/permissions';
import {
  CaseStatusBadge,
  LoadErrorState,
  MODERATION_CRUMB,
  NoModerationAccess,
  STATE_BOX,
} from '../moderation-ui';
import {
  AssignDialog,
  CloseDialog,
  EscalateDialog,
  SendBackDialog,
  useAssignToMe,
} from './case-dialogs';
import { DecisionForm, DecisionSummary } from './case-decision';
import { EvidenceSection } from './case-evidence';
import { PersonCard, ProgressCard, ReportCard } from './case-side';
import { EscalationSection, HistorySection } from './case-timeline';

type CaseTab = 'evidence' | 'decision' | 'escalation' | 'history';
type Dialog = 'assign' | 'escalate' | 'sendBack' | 'close' | null;

const QUEUE_CRUMB = { label: 'Queue', href: '/moderation' };

/** Moderation › Queue › one report: evidence, decision, escalation and history. */
export function CasePage({ id }: { id: string }) {
  const { canView, canManage, adminId, isSuperAdmin } = useModerationPermissions();
  const query = useCase(id);
  const item = query.data;
  const [dialog, setDialog] = useState<Dialog>(null);
  const assignToMe = useAssignToMe(id, item?.number ?? 'This report', adminId);

  const canAct = Boolean(item && canManage && item.can.manage);
  const actions = item && canAct ? headerActions(item, isSuperAdmin, setDialog, assignToMe) : null;
  const severity = item ? SEVERITY_BADGES[item.severity].label : '';

  return (
    <>
      <PageHeader
        title={item?.number ?? 'Report'}
        badge={item ? <CaseStatusBadge status={item.status} /> : undefined}
        description={item ? caseTitle(item) : query.isPending ? 'Loading the report…' : undefined}
        breadcrumb={[MODERATION_CRUMB, QUEUE_CRUMB, { label: item?.number ?? 'Report' }]}
        back={{ href: '/moderation', label: 'Queue' }}
        stats={
          item
            ? [
                { label: 'Severity', value: severity },
                { label: 'Reported', value: formatWhen(item.createdAt) },
                item.status === 'closed'
                  ? {
                      label: 'Closed',
                      value: formatWhen(
                        [...item.timeline].reverse().find((e) => e.kind === 'closed')?.at ??
                          item.decision?.createdAt ??
                          item.createdAt,
                      ),
                    }
                  : { label: 'Due', value: item.isOverdue ? 'Overdue' : formatWhen(item.dueAt) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={actions}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <section className="rounded-xl bg-surface shadow-elevation-xs">
            <NoModerationAccess />
          </section>
        ) : query.isPending ? (
          <CaseSkeleton />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <section className="rounded-xl bg-surface shadow-elevation-xs">
              <div className={STATE_BOX}>
                <EmptyState
                  icon={SearchX}
                  title="We couldn’t find this report"
                  description="It may have been merged into another report, or the link is wrong."
                  actions={
                    <Link href="/moderation" className={buttonVariants({ variant: 'secondary' })}>
                      Back to the queue
                    </Link>
                  }
                />
              </div>
            </section>
          ) : (
            <section className="rounded-xl bg-surface shadow-elevation-xs">
              <LoadErrorState
                title="We couldn’t load this report"
                error={query.error}
                onRetry={() => void query.refetch()}
                isRetrying={query.isFetching}
              />
            </section>
          )
        ) : (
          <CaseBody item={query.data} canAct={canAct} phoneActions={actions} onDialog={setDialog} />
        )}
      </PageContent>

      {item && dialog === 'assign' ? (
        <AssignDialog item={item} adminId={adminId} onClose={() => setDialog(null)} />
      ) : null}
      {item && dialog === 'escalate' ? (
        <EscalateDialog item={item} onClose={() => setDialog(null)} />
      ) : null}
      {item && dialog === 'sendBack' ? (
        <SendBackDialog item={item} onClose={() => setDialog(null)} />
      ) : null}
      {item && dialog === 'close' ? (
        <CloseDialog item={item} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}

const HEADER_BUTTON = 'border-transparent';

function headerActions(
  item: CaseDetail,
  isSuperAdmin: boolean,
  setDialog: (dialog: Dialog) => void,
  assignToMe: ReturnType<typeof useAssignToMe>,
): ReactNode {
  switch (item.status) {
    case 'submitted':
      return (
        <>
          <Button variant="secondary" className={HEADER_BUTTON} onClick={() => setDialog('assign')}>
            <UserPlus aria-hidden className="size-4" />
            Assign
          </Button>
          <Button
            variant="secondary"
            className={HEADER_BUTTON}
            onClick={assignToMe.run}
            isLoading={assignToMe.isPending}
            loadingLabel="Assigning…"
          >
            <UserCheck aria-hidden className="size-4" />
            Assign to me
          </Button>
        </>
      );
    case 'underReview':
      return (
        <>
          <Button
            variant="secondary"
            className={HEADER_BUTTON}
            onClick={() => setDialog('escalate')}
          >
            <ArrowUpRight aria-hidden className="size-4" />
            Escalate
          </Button>
          <Button variant="secondary" className={HEADER_BUTTON} onClick={() => setDialog('assign')}>
            <UserPlus aria-hidden className="size-4" />
            Assign
          </Button>
        </>
      );
    case 'escalated':
      return (
        <>
          {isSuperAdmin && item.can.decide ? (
            <Button
              variant="secondary"
              className={HEADER_BUTTON}
              onClick={() => setDialog('sendBack')}
            >
              <CornerUpLeft aria-hidden className="size-4" />
              Send back
            </Button>
          ) : null}
          <Button variant="secondary" className={HEADER_BUTTON} onClick={() => setDialog('assign')}>
            <UserPlus aria-hidden className="size-4" />
            Assign
          </Button>
        </>
      );
    case 'decided':
      return (
        <Button variant="secondary" className={HEADER_BUTTON} onClick={() => setDialog('close')}>
          Close report
        </Button>
      );
    default:
      return null;
  }
}

function defaultTab(item: CaseDetail): CaseTab {
  return item.decision ? 'decision' : 'evidence';
}

function CaseBody({
  item,
  canAct,
  phoneActions,
  onDialog,
}: {
  item: CaseDetail;
  canAct: boolean;
  phoneActions: ReactNode;
  onDialog: (dialog: Dialog) => void;
}) {
  const { canManage, isSuperAdmin } = useModerationPermissions();
  const [tab, setTab] = useState<CaseTab>(() => defaultTab(item));
  const isClosed = item.status === 'closed';
  const tabs = [
    { key: 'evidence' as const, label: 'Evidence' },
    { key: 'decision' as const, label: 'Decision' },
    ...(isClosed && !item.escalation ? [] : [{ key: 'escalation' as const, label: 'Escalation' }]),
    { key: 'history' as const, label: 'History' },
  ];
  const current = tabs.some((t) => t.key === tab) ? tab : 'evidence';
  const canDecide = canAct && item.can.decide;
  const canEscalate = canAct && (item.status === 'submitted' || item.status === 'underReview');

  return (
    <div className="flex flex-col gap-5">
      {phoneActions ? (
        <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{phoneActions}</div>
      ) : null}
      <SegmentedTabs label="Report sections" tabs={tabs} value={current} onChange={setTab} />
      {!canManage && !isClosed ? (
        <Alert tone="info" title="You can view this report">
          Deciding, assigning and escalating need the moderation.manage permission.
        </Alert>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div key={current} className="flex min-w-0 flex-col gap-5">
          <PersonCard item={item} index={0} />
          {current === 'evidence' ? <EvidenceSection item={item} index={1} /> : null}
          {current === 'decision' ? (
            <DecisionPanel
              item={item}
              canDecide={canDecide}
              isSuperAdmin={isSuperAdmin}
              onClose={canAct ? () => onDialog('close') : undefined}
              onSeeEscalation={() => setTab('escalation')}
            />
          ) : null}
          {current === 'escalation' ? (
            <>
              <EscalationSection
                item={item}
                index={1}
                canEscalate={canEscalate}
                onEscalate={() => onDialog('escalate')}
              />
              {item.status === 'escalated' && isSuperAdmin && item.can.decide ? (
                <Alert tone="info" title="You can decide or send it back">
                  Decide on the Decision tab. Send it back with advice if a moderator can handle it.
                </Alert>
              ) : null}
            </>
          ) : null}
          {current === 'history' ? <HistorySection item={item} index={1} /> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <ReportCard item={item} index={1} />
          <ProgressCard item={item} index={2} />
        </div>
      </div>
    </div>
  );
}

function DecisionPanel({
  item,
  canDecide,
  isSuperAdmin,
  onClose,
  onSeeEscalation,
}: {
  item: CaseDetail;
  canDecide: boolean;
  isSuperAdmin: boolean;
  onClose?: () => void;
  onSeeEscalation: () => void;
}) {
  if (item.decision) return <DecisionSummary item={item} index={1} onClose={onClose} />;
  if (item.status === 'escalated' && !isSuperAdmin) {
    return (
      <Alert tone="info" title="Waiting for a Super Admin">
        A Super Admin decides escalated reports, or sends them back with advice.{' '}
        <button type="button" onClick={onSeeEscalation} className="font-medium text-link underline">
          See why it was escalated
        </button>
      </Alert>
    );
  }
  if (!canDecide) {
    return (
      <Alert tone="info" title="No decision yet">
        Deciding needs the moderation.manage permission.
      </Alert>
    );
  }
  return <DecisionForm item={item} index={1} />;
}

function CaseSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the report…
      </p>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-10 w-80 max-w-full rounded-lg" />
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
      <div className="flex flex-col gap-5">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
          >
            <Skeleton className="h-5 w-24" />
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
