'use client';

import { CircleAlert, History } from 'lucide-react';
import { useId, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_ERROR_CODES as CODES,
  MODERATION_LIMITS,
  type AppealAnswer,
  type AppealRow,
  type DecisionKind,
} from '../../api/contract';
import { useAnswerAppeal } from '../../api/queries';
import {
  APPEAL_BADGES,
  adminName,
  decisionLabel,
  formatDay,
  formatWhenInSentence,
} from '../../lib/format';

const firstName = (fullName: string) => fullName.split(/\s+/)[0] ?? fullName;

/** What keeping or changing the decision means, in a line. */
function outcomeLines(kind: DecisionKind, name: string) {
  const keep: Record<DecisionKind, string> = {
    dismiss: 'The report stays dismissed.',
    warn: 'The warning stays on their record.',
    restrict: `${name} still can’t send messages until it ends.`,
    suspend: `${name} stays suspended.`,
    block: `${name} stays blocked.`,
  };
  const change: Record<DecisionKind, string> = {
    dismiss: 'The report is reopened.',
    warn: 'The warning is removed from their record.',
    restrict: `${name} can send messages again.`,
    suspend: `${name}’s account is reactivated.`,
    block: `${name}’s account is reactivated.`,
  };
  return { keep: keep[kind], change: change[kind] };
}

/** One appeal: what they say, and keep or change the decision with a reason. */
export function AppealDialog({ appeal, onClose }: { appeal: AppealRow; onClose: () => void }) {
  const answer = useAnswerAppeal();
  const groupId = useId();
  const [outcome, setOutcome] = useState<AppealAnswer['outcome'] | null>(null);
  const [note, setNote] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const name = firstName(appeal.person.fullName);
  const lines = outcomeLines(appeal.decision.kind, name);
  const isWaiting = appeal.status === 'waiting';
  const trimmed = note.trim();
  const outcomeError = hasTried && !outcome ? 'Choose what to do.' : null;
  const noteError = !hasTried
    ? null
    : !trimmed
      ? 'Enter a reason before you save.'
      : trimmed.length < MODERATION_LIMITS.reasonMin
        ? 'Add a few more words.'
        : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!outcome || !trimmed || trimmed.length < MODERATION_LIMITS.reasonMin) return;
    answer.mutate(
      { id: appeal.id, answer: { outcome, note: trimmed } },
      {
        onSuccess: () => {
          notify.success({
            id: 'moderation-appeal-answered',
            title: outcome === 'keep' ? 'Decision kept' : 'Decision changed',
            description: `${appeal.person.fullName} was told by email.`,
          });
          onClose();
        },
        onError: (failure) => {
          if (isApiError(failure) && failure.code === CODES.notAllowed) {
            setProblem('You made this decision, so someone else must answer the appeal.');
            return;
          }
          if (isApiError(failure) && failure.code === CODES.invalidState) {
            setProblem('Someone already answered this appeal. Close this to see their answer.');
            return;
          }
          if (isApiError(failure) && failure.status >= 400 && failure.status < 500) {
            notifyRequestFailure(failure);
            return;
          }
          setProblem('We couldn’t save your answer. Nothing was changed. Try again.');
        },
      },
    );
  };

  const facts = [
    { label: 'Decision', value: `${decisionLabel(appeal.decision)}, ${appeal.case.number}` },
    {
      label: 'Decided by',
      value: `${adminName(appeal.decision.decidedBy)}, ${formatDay(appeal.decision.createdAt)}`,
    },
    { label: 'What they say', value: `“${appeal.message}”` },
  ];

  return (
    <DialogFrame
      open
      onClose={answer.isPending ? undefined : onClose}
      icon={History}
      tone="brand"
      title={`Appeal from ${appeal.person.fullName}`}
      description={`${appeal.number}, sent ${formatWhenInSentence(appeal.createdAt)}.`}
      onSubmit={isWaiting && appeal.canAnswer ? submit : undefined}
      footer={
        isWaiting && appeal.canAnswer ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={answer.isPending}>
              Cancel
            </Button>
            <Button type="submit" isLoading={answer.isPending} loadingLabel="Saving…">
              Save
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      <dl className="flex flex-col rounded-lg border border-line">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="flex items-start justify-between gap-4 border-t border-line px-3.5 py-2.5 first:border-t-0"
          >
            <dt className="shrink-0 text-body-sm text-fg-secondary">{fact.label}</dt>
            <dd className="min-w-0 text-right text-body-sm font-medium break-words text-fg">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>

      {!isWaiting ? (
        <div className="flex flex-col gap-1 rounded-lg bg-canvas px-3.5 py-3">
          <p className="text-caption font-medium text-fg-secondary">
            {APPEAL_BADGES[appeal.status].label}
            {appeal.answeredBy ? ` by ${appeal.answeredBy.fullName}` : ''}
            {appeal.answeredAt ? `, ${formatWhenInSentence(appeal.answeredAt)}` : ''}
          </p>
          <p className="text-body-sm break-words whitespace-pre-line text-fg">
            {appeal.answerNote ?? 'No reason recorded.'}
          </p>
        </div>
      ) : !appeal.canAnswer ? (
        <Alert tone="info" title="Someone else answers this appeal">
          Whoever made the decision can’t answer the appeal against it.
        </Alert>
      ) : (
        <>
          <fieldset
            className="flex flex-col gap-2.5"
            aria-describedby={outcomeError ? `${groupId}-error` : undefined}
          >
            <legend className="sr-only">What to do</legend>
            {(
              [
                { value: 'keep', label: 'Keep the decision', detail: lines.keep },
                { value: 'change', label: 'Change the decision', detail: lines.change },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-[background-color,border-color] duration-150',
                  outcome === option.value
                    ? 'border-focus bg-brand-soft'
                    : 'border-line hover:bg-canvas',
                  outcomeError && 'border-danger',
                )}
              >
                <input
                  type="radio"
                  name={groupId}
                  value={option.value}
                  checked={outcome === option.value}
                  onChange={() => setOutcome(option.value)}
                  disabled={answer.isPending}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--sp-action-primary)]"
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body-sm font-medium text-fg">{option.label}</span>
                  <span className="text-caption text-fg-secondary">{option.detail}</span>
                </span>
              </label>
            ))}
            {outcomeError ? (
              <p
                id={`${groupId}-error`}
                className="flex items-center gap-1 text-caption text-danger-fg"
              >
                <CircleAlert aria-hidden className="size-3.5 shrink-0" />
                {outcomeError}
              </p>
            ) : null}
          </fieldset>
          <TextAreaField
            label="Reason (required)"
            value={note}
            maxLength={MODERATION_LIMITS.note}
            onChange={(event) => setNote(event.target.value)}
            helper="Recorded in the audit log."
            error={noteError}
            disabled={answer.isPending}
            className="[&_textarea]:h-24"
          />
          {problem ? <Alert tone="error" title={problem} /> : null}
        </>
      )}
    </DialogFrame>
  );
}
