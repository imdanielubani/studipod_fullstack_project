'use client';

import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { isApiError } from '@/services/http/api-error';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type InactivityRule,
  type ReminderRuleKey,
  type ReminderRules,
  type SessionRule,
} from '../../api/contract';
import { useReminderRules, useSaveReminderRule, type SaveRuleInput } from '../../api/queries';
import { changedBadge } from '../../lib/format';
import { useLeaveGuard } from '../../lib/leave-guard';
import { useNotificationPermissions } from '../../lib/permissions';
import {
  inactivityChanges,
  reminderOrderProblem,
  sessionChanges,
  unsavedLine,
} from '../../lib/rules';
import { DiscardDialog, PublishDialog, SaveFailedDialog } from '../editor/editor-dialogs';
import {
  ChangesBar,
  LeaveDialog,
  LoadErrorState,
  NOTIFICATIONS_CRUMB,
  NoNotificationsAccess,
} from '../notifications-ui';
import { BillingSections, InactivitySections, SessionSections } from './rule-sections';
import { ScheduleRuleEditor } from './schedule-rule-editor';

const TABS: ReadonlyArray<{ key: ReminderRuleKey; label: string }> = [
  { key: 'session', label: 'Session' },
  { key: 'billing', label: 'Billing' },
  { key: 'inactivity', label: 'Inactivity' },
  { key: 'setup', label: 'Getting started' },
  { key: 'digests', label: 'Updates' },
];

const tabOf = (value: string | null): ReminderRuleKey =>
  value === 'billing' || value === 'inactivity' || value === 'setup' || value === 'digests'
    ? value
    : 'session';

/** Notifications › Reminder rules: when StudiPod reminds candidates. */
export function RemindersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { canView } = useNotificationPermissions();
  const rules = useReminderRules(canView);
  const tab = tabOf(params.get('tab'));

  const latest = (() => {
    if (!rules.data) return null;
    const dates = [
      rules.data.session.updatedAt,
      rules.data.inactivity.updatedAt,
      rules.data.setup.updatedAt,
      rules.data.digests.updatedAt,
    ].filter((value): value is string => Boolean(value));
    return dates.sort().at(-1) ?? null;
  })();
  const badge = changedBadge(latest);

  const header = (
    <PageHeader
      title="Reminder rules"
      badge={
        badge ? (
          <Badge tone="neutral" showDot>
            {badge}
          </Badge>
        ) : undefined
      }
      description="When StudiPod reminds candidates. People can turn off any reminder for themselves."
      breadcrumb={[NOTIFICATIONS_CRUMB, { label: 'Reminder rules' }]}
    />
  );

  if (!canView) {
    return (
      <>
        {header}
        <PageContent>
          <NoNotificationsAccess boxed />
        </PageContent>
      </>
    );
  }

  const setTab = (next: ReminderRuleKey) => {
    const query = next === 'session' ? '' : `?tab=${next}`;
    router.replace(`${pathname}${query}` as Route, { scroll: false });
  };

  return (
    <>
      {header}
      <PageContent className="pt-4 md:pt-0">
        <div className="mb-5 flex w-fit max-w-full rounded-xl bg-surface p-1.5 shadow-elevation-xs">
          <SegmentedTabs label="Reminders" value={tab} onChange={setTab} tabs={TABS} />
        </div>
        {rules.isPending ? (
          <RulesSkeleton />
        ) : rules.isError ? (
          <LoadErrorState
            title="We couldn’t load the reminder rules"
            error={rules.error}
            onRetry={() => void rules.refetch()}
            isRetrying={rules.isFetching}
          />
        ) : tab === 'billing' ? (
          <div className="flex flex-col gap-5">
            <Alert tone="info" title="Billing isn’t live yet">
              These reminders start when paid plans do. Until then they can’t be changed.
            </Alert>
            <BillingSections rule={rules.data.billing} />
          </div>
        ) : tab === 'setup' || tab === 'digests' ? (
          <ScheduleRuleEditor
            key={`${tab}:${rules.data[tab].updatedAt ?? 'default'}`}
            ruleKey={tab}
            rules={rules.data}
          />
        ) : (
          <RuleEditor
            key={`${tab}:${rules.data[tab].updatedAt ?? 'default'}`}
            ruleKey={tab}
            rules={rules.data}
          />
        )}
      </PageContent>
    </>
  );
}

type Dialog = 'review' | 'discard' | 'failed' | null;

/** The editable rule on screen, with its changes bar, review and guards. */
function RuleEditor({
  ruleKey,
  rules,
}: {
  ruleKey: 'session' | 'inactivity';
  rules: ReminderRules;
}) {
  const { canManage } = useNotificationPermissions();
  const save = useSaveReminderRule();
  const savedSession = pickSession(rules);
  const savedInactivity = pickInactivity(rules);
  const [session, setSession] = useState<SessionRule>(savedSession);
  const [inactivity, setInactivity] = useState<InactivityRule>(savedInactivity);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [serverProblem, setServerProblem] = useState<string | null>(null);
  const [lastReason, setLastReason] = useState<string | undefined>(undefined);

  const isSession = ruleKey === 'session';
  const changes = isSession
    ? sessionChanges(savedSession, session)
    : inactivityChanges(savedInactivity, inactivity);
  const problem = (isSession ? reminderOrderProblem(session) : null) ?? serverProblem;
  const hasChanges = changes.length > 0;
  const guard = useLeaveGuard(hasChanges);

  const input = (reason: string | undefined): SaveRuleInput =>
    isSession
      ? { key: 'session', settings: session, reason }
      : { key: 'inactivity', settings: inactivity, reason };

  const run = (reason: string | undefined) => {
    setLastReason(reason);
    save.mutate(input(reason), {
      onSuccess: () => {
        setDialog(null);
        notify.success({
          id: 'reminder-rules-saved',
          title: 'Reminder rules saved',
          description: 'They apply from now on.',
        });
      },
      onError: (error) => {
        if (isApiError(error) && error.code === CODES.reminderOrder) {
          setServerProblem('Must be later than the first reminder.');
          setDialog(null);
          return;
        }
        setFailure(error);
        setDialog('failed');
      },
    });
  };

  const discard = () => {
    setSession(savedSession);
    setInactivity(savedInactivity);
    setServerProblem(null);
    setDialog(null);
  };

  return (
    <>
      {!canManage ? (
        <Alert tone="info" title="You can view these rules" className="mb-5">
          Changing them needs the notifications.manage permission.
        </Alert>
      ) : null}
      <div className="flex flex-col gap-5">
        {isSession ? (
          <SessionSections
            saved={savedSession}
            draft={session}
            disabled={!canManage || save.isPending}
            onChange={(next) => {
              setSession(next);
              setServerProblem(null);
            }}
          />
        ) : (
          <InactivitySections
            saved={savedInactivity}
            draft={inactivity}
            disabled={!canManage || save.isPending}
            onChange={setInactivity}
          />
        )}
      </div>
      {canManage && hasChanges ? (
        <ChangesBar
          title={unsavedLine(changes.length)}
          detail={
            problem ??
            (isSession ? 'Saving asks for a reason.' : 'They apply from the next reminder.')
          }
          onDiscard={() => setDialog('discard')}
          actionLabel={isSession ? 'Review & save' : 'Save changes'}
          onAction={() => (isSession ? setDialog('review') : run(undefined))}
          isActionDisabled={Boolean(problem)}
          isPending={save.isPending && dialog === null}
          pendingLabel="Saving…"
        />
      ) : null}
      {dialog === 'review' ? (
        <PublishDialog
          title={`Review ${changes.length} change${changes.length === 1 ? '' : 's'}`}
          description="They apply to reminders sent from now on."
          changes={changes}
          isPending={save.isPending}
          onPublish={run}
          onClose={() => setDialog(null)}
          confirmLabel="Save changes"
          pendingLabel="Saving…"
        />
      ) : null}
      {dialog === 'failed' ? (
        <SaveFailedDialog
          title="We couldn’t save the rules"
          error={failure}
          isRetrying={save.isPending}
          onRetry={() => run(lastReason)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'discard' ? (
        <DiscardDialog
          count={changes.length}
          description="The rules go back to the saved ones."
          onDiscard={discard}
          onClose={() => setDialog(null)}
        />
      ) : null}
      <LeaveDialog open={guard.isAsking} onStay={guard.stay} onLeave={guard.leave} />
    </>
  );
}

function pickSession(rules: ReminderRules): SessionRule {
  const { firstBefore, secondBefore, roomOpen, missedSession, ignoreQuietHours, rateSession } =
    rules.session;
  return { firstBefore, secondBefore, roomOpen, missedSession, ignoreQuietHours, rateSession };
}

function pickInactivity(rules: ReminderRules): InactivityRule {
  const { comeBack, comeBackAfterDays, examDays } = rules.inactivity;
  return { comeBack, comeBackAfterDays, examDays };
}

function RulesSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy aria-label="Loading the reminder rules">
      {[0, 1, 2].map((key) => (
        <div
          key={key}
          className="grid gap-5 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm md:grid-cols-[260px_1fr]"
        >
          <div className="flex gap-3">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-44" />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
