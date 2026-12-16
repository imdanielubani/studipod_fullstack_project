'use client';

import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { notify } from '@/components/ui/toast';
import { isApiError } from '@/services/http/api-error';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type DigestsRule,
  type ReminderRules,
  type SetupRule,
} from '../../api/contract';
import { useSaveReminderRule, type SaveRuleInput } from '../../api/queries';
import { useLeaveGuard } from '../../lib/leave-guard';
import { useNotificationPermissions } from '../../lib/permissions';
import { digestsChanges, setupChanges, setupProblems, unsavedLine } from '../../lib/rules';
import { DiscardDialog, SaveFailedDialog } from '../editor/editor-dialogs';
import { ChangesBar, LeaveDialog } from '../notifications-ui';
import { DigestsSections, SetupSections } from './schedule-sections';

type Dialog = 'discard' | 'failed' | null;

export function pickSetup(rules: ReminderRules): SetupRule {
  const {
    finishSetup,
    finishSetupFirstHours,
    finishSetupSecondDays,
    examCountdown,
    availabilityNudge,
    availabilityFirstDays,
    availabilitySecondDays,
    sendAtHour,
  } = rules.setup;
  return {
    finishSetup,
    finishSetupFirstHours,
    finishSetupSecondDays,
    examCountdown,
    availabilityNudge,
    availabilityFirstDays,
    availabilitySecondDays,
    sendAtHour,
  };
}

export function pickDigests(rules: ReminderRules): DigestsRule {
  const { newPeople, newPeopleEmail, newExams, newExamsPush, weeklySummary, weeklySummaryPush } =
    rules.digests;
  return { newPeople, newPeopleEmail, newExams, newExamsPush, weeklySummary, weeklySummaryPush };
}

/**
 * Getting started and Updates: switches and timings saved straight away (no reason asked),
 * with the same changes bar, discard and leave guard as the other rules.
 */
export function ScheduleRuleEditor({
  ruleKey,
  rules,
}: {
  ruleKey: 'setup' | 'digests';
  rules: ReminderRules;
}) {
  const { canManage } = useNotificationPermissions();
  const save = useSaveReminderRule();
  const savedSetup = pickSetup(rules);
  const savedDigests = pickDigests(rules);
  const [setup, setSetup] = useState<SetupRule>(savedSetup);
  const [digests, setDigests] = useState<DigestsRule>(savedDigests);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [serverProblem, setServerProblem] = useState<string | null>(null);

  const isSetup = ruleKey === 'setup';
  const changes = isSetup ? setupChanges(savedSetup, setup) : digestsChanges(savedDigests, digests);
  const localProblem = isSetup ? Object.values(setupProblems(setup))[0] : undefined;
  const problem = localProblem ?? serverProblem;
  const hasChanges = changes.length > 0;
  const guard = useLeaveGuard(hasChanges);

  const input: SaveRuleInput = isSetup
    ? { key: 'setup', settings: setup }
    : { key: 'digests', settings: digests };

  const run = () => {
    save.mutate(input, {
      onSuccess: () => {
        setDialog(null);
        notify.success({
          id: 'reminder-rules-saved',
          title: 'Reminder rules saved',
          description: 'They apply from the next hourly run.',
        });
      },
      onError: (error) => {
        if (isApiError(error) && error.code === CODES.reminderOrder) {
          setServerProblem('Must be later than the first reminder.');
          return;
        }
        setFailure(error);
        setDialog('failed');
      },
    });
  };

  const discard = () => {
    setSetup(savedSetup);
    setDigests(savedDigests);
    setServerProblem(null);
    setDialog(null);
  };

  const disabled = !canManage || save.isPending;
  return (
    <>
      {!canManage ? (
        <Alert tone="info" title="You can view these rules" className="mb-5">
          Changing them needs the notifications.manage permission.
        </Alert>
      ) : null}
      <div className="flex flex-col gap-5">
        {isSetup ? (
          <SetupSections
            saved={savedSetup}
            draft={setup}
            disabled={disabled}
            onChange={(next) => {
              setSetup(next);
              setServerProblem(null);
            }}
          />
        ) : (
          <DigestsSections draft={digests} disabled={disabled} onChange={setDigests} />
        )}
      </div>
      {canManage && hasChanges ? (
        <ChangesBar
          title={unsavedLine(changes.length)}
          detail={problem ?? 'They apply from the next hourly run.'}
          onDiscard={() => setDialog('discard')}
          actionLabel="Save changes"
          onAction={run}
          isActionDisabled={Boolean(problem)}
          isPending={save.isPending}
          pendingLabel="Saving…"
        />
      ) : null}
      {dialog === 'failed' ? (
        <SaveFailedDialog
          title="We couldn’t save the rules"
          error={failure}
          isRetrying={save.isPending}
          onRetry={run}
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
