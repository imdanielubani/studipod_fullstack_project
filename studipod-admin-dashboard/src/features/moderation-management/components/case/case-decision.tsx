'use client';

import { useQueryClient } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { useId, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { EffectList } from '@/features/examination-management/components/shared/dialogs';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_ERROR_CODES as CODES,
  MODERATION_LIMITS,
  REASON_CATEGORIES,
  RESTRICT_DAYS,
  type CaseDetail,
  type DecisionInput,
  type DecisionKind,
  type ModerationChallenge,
  type ReasonCategory,
  type RestrictDays,
} from '../../api/contract';
import { moderationKeys, useDecideCase } from '../../api/queries';
import {
  APPEAL_BADGES,
  DECISION_OPTIONS,
  NEEDS_CODE,
  REASON_CATEGORY_OPTIONS,
  adminName,
  decisionEffects,
  decisionOutcome,
  decisionToast,
  formatDay,
  formatWhenInSentence,
  plural,
} from '../../lib/format';
import { CodeDialog, CodeNote } from '../code-dialog';
import { SettingsCard } from '../moderation-ui';

const CONFIRM_LABELS: Record<DecisionKind, { label: string; pending: string; phrase: string }> = {
  dismiss: { label: 'Dismiss', pending: 'Saving…', phrase: 'dismissing' },
  warn: { label: 'Send warning', pending: 'Saving…', phrase: 'warning' },
  restrict: { label: 'Restrict messaging', pending: 'Restricting…', phrase: 'restricting' },
  suspend: { label: 'Suspend account', pending: 'Suspending…', phrase: 'suspending' },
  block: { label: 'Block account', pending: 'Blocking…', phrase: 'blocking' },
};

const DAY_OPTIONS = RESTRICT_DAYS.map((days) => ({
  value: String(days),
  label: plural(days, 'day'),
}));

const asCategory = (reason: string): ReasonCategory =>
  (REASON_CATEGORIES as ReadonlyArray<string>).includes(reason)
    ? (reason as ReasonCategory)
    : 'other';

/** The saved decision, and Close for a decided report. */
export function DecisionSummary({
  item,
  index = 0,
  onClose,
}: {
  item: CaseDetail;
  index?: number;
  onClose?: () => void;
}) {
  const decision = item.decision;
  if (!decision) return null;
  const until =
    decision.kind === 'restrict' && decision.endsAt
      ? formatDay(decision.endsAt)
      : decision.kind === 'suspend'
        ? 'Reactivated by an admin'
        : decision.kind === 'block'
          ? 'Permanent'
          : null;
  const appeal = decision.appeal
    ? `${decision.appeal.number}, ${APPEAL_BADGES[decision.appeal.status].label.toLowerCase()}`
    : decision.kind === 'dismiss'
      ? 'Not needed'
      : `None yet. Open until ${formatDay(decision.appealBy)}`;
  return (
    <SettingsCard
      index={index}
      title="Decision"
      action={
        item.status === 'decided' && onClose ? (
          <Button onClick={onClose}>Close report</Button>
        ) : undefined
      }
    >
      <Facts
        rows={[
          { label: 'Decision', value: decisionOutcome(decision) },
          ...(until ? [{ label: 'Until', value: until }] : []),
          {
            label: 'Decided by',
            value: `${adminName(decision.decidedBy)}, ${formatWhenInSentence(decision.createdAt)}`,
          },
          { label: 'Appeal', value: appeal },
          ...(decision.reversedAt
            ? [{ label: 'Changed on appeal', value: formatWhenInSentence(decision.reversedAt) }]
            : []),
        ]}
      />
      <p className="rounded-lg bg-canvas px-3.5 py-3 text-body-sm break-words whitespace-pre-line text-fg">
        “{decision.note}”
      </p>
      {item.status === 'decided' ? (
        <Alert tone="info" title="Close the report when you’re done">
          People who reported it are told it was dealt with, and it moves to History.
        </Alert>
      ) : null}
    </SettingsCard>
  );
}

/** Choose a decision, with a reason; restrict, suspend and block need the emailed code. */
export function DecisionForm({ item, index = 0 }: { item: CaseDetail; index?: number }) {
  const queryClient = useQueryClient();
  const decide = useDecideCase();
  const groupId = useId();
  const [kind, setKind] = useState<DecisionKind | null>(null);
  const [days, setDays] = useState<RestrictDays>(7);
  const [category, setCategory] = useState<ReasonCategory>(asCategory(item.reason));
  const [note, setNote] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<{ title: string; text: string } | null>(null);
  const [challenge, setChallenge] = useState<{
    value: ModerationChallenge;
    input: DecisionInput;
  } | null>(null);
  const trimmed = note.trim();
  const kindError = hasTried && !kind ? 'Choose a decision.' : null;
  const noteError = !hasTried
    ? null
    : !trimmed
      ? 'Enter a reason before you continue.'
      : trimmed.length < MODERATION_LIMITS.reasonMin
        ? 'Add a few more words.'
        : null;
  const needsCode = kind ? NEEDS_CODE.has(kind) : false;
  const name = item.subject.fullName;

  const done = (decided: DecisionKind) => {
    const toast = decisionToast(decided, name, item.number);
    notify.success({ id: 'moderation-decided', ...toast });
  };

  const handleProblem = (code: string): boolean => {
    if (code === CODES.alreadyDecided) {
      setProblem({
        title: 'Someone already decided this report',
        text: 'Nothing was saved. Refresh to see their decision.',
      });
      setChallenge(null);
      void queryClient.invalidateQueries({ queryKey: moderationKeys.case(item.id) });
      return true;
    }
    if (code === CODES.notAllowed) {
      setProblem({
        title: 'Only a Super Admin can decide this',
        text: 'It’s escalated. Ask a Super Admin to decide it or send it back.',
      });
      setChallenge(null);
      return true;
    }
    if (code === CODES.invalidState) {
      setProblem({
        title: 'This report changed',
        text: 'Nothing was saved. Refresh and check it again.',
      });
      setChallenge(null);
      return true;
    }
    return false;
  };

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!kind || !trimmed || trimmed.length < MODERATION_LIMITS.reasonMin) return;
    const input: DecisionInput = {
      kind,
      reasonCategory: category,
      note: trimmed,
      ...(kind === 'restrict' ? { days } : {}),
    };
    decide.mutate(
      { id: item.id, input },
      {
        onSuccess: (result) => {
          if ('challenge' in result) {
            setChallenge({ value: result.challenge, input });
            return;
          }
          done(kind);
        },
        onError: (failure) => {
          if (isApiError(failure) && handleProblem(failure.code)) return;
          if (isApiError(failure) && failure.status >= 400 && failure.status < 500) {
            notifyRequestFailure(failure);
            return;
          }
          setProblem({
            title: 'We couldn’t save the decision',
            text: 'Nothing was changed. Try again in a moment.',
          });
        },
      },
    );
  };

  return (
    <SettingsCard index={index} title="Choose a decision">
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <fieldset
          className="flex flex-col gap-2.5"
          aria-describedby={kindError ? `${groupId}-error` : undefined}
        >
          <legend className="sr-only">Decision</legend>
          {DECISION_OPTIONS.map((option) => {
            const isChosen = kind === option.kind;
            return (
              <label
                key={option.kind}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-[background-color,border-color] duration-150',
                  isChosen ? 'border-focus bg-brand-soft' : 'border-line hover:bg-canvas',
                  kindError && 'border-danger',
                )}
              >
                <input
                  type="radio"
                  name={groupId}
                  value={option.kind}
                  checked={isChosen}
                  onChange={() => setKind(option.kind)}
                  disabled={decide.isPending}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--sp-action-primary)]"
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body-sm font-medium text-fg">{option.label}</span>
                  <span className="text-caption text-fg-secondary">{option.description}</span>
                </span>
              </label>
            );
          })}
          {kindError ? (
            <p
              id={`${groupId}-error`}
              className="flex items-center gap-1 text-caption text-danger-fg"
            >
              <CircleAlert aria-hidden className="size-3.5 shrink-0" />
              {kindError}
            </p>
          ) : null}
        </fieldset>

        {kind ? (
          <div className="flex flex-col gap-5 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
            <div className="grid gap-4 sm:grid-cols-2">
              {kind === 'restrict' ? (
                <SelectField
                  label="How long"
                  options={DAY_OPTIONS}
                  value={String(days)}
                  onChange={(value) => setDays(Number(value) as RestrictDays)}
                  disabled={decide.isPending}
                />
              ) : null}
              <SelectField
                label="Reason category"
                options={REASON_CATEGORY_OPTIONS}
                value={category}
                onChange={(value) => setCategory(value as ReasonCategory)}
                helper="The person reported sees this, not your reason."
                disabled={decide.isPending}
              />
            </div>
            <EffectList
              title="What will happen"
              tone={kind === 'suspend' || kind === 'block' ? 'danger' : 'neutral'}
              items={decisionEffects(kind, name, days)}
            />
          </div>
        ) : null}

        <TextAreaField
          label="Reason (required)"
          value={note}
          maxLength={MODERATION_LIMITS.note}
          onChange={(event) => setNote(event.target.value)}
          helper="Recorded in the audit log. The person reported sees only the outcome."
          error={noteError}
          disabled={decide.isPending}
          className="[&_textarea]:h-24"
        />
        {problem ? (
          <Alert tone="error" title={problem.title}>
            {problem.text}
          </Alert>
        ) : null}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {needsCode ? <CodeNote /> : <span />}
          <Button
            type="submit"
            variant={kind === 'suspend' || kind === 'block' ? 'danger' : 'primary'}
            isLoading={decide.isPending}
            loadingLabel={needsCode ? 'Sending code…' : 'Saving…'}
            className="max-sm:w-full"
          >
            {needsCode ? 'Continue' : 'Save decision'}
          </Button>
        </div>
      </form>

      {challenge ? (
        <CodeDialog
          challenge={challenge.value}
          phrase={`${CONFIRM_LABELS[challenge.input.kind].phrase} ${name}`}
          confirmLabel={CONFIRM_LABELS[challenge.input.kind].label}
          pendingLabel={CONFIRM_LABELS[challenge.input.kind].pending}
          isDestructive={challenge.input.kind !== 'restrict'}
          onBack={() => setChallenge(null)}
          onClose={() => setChallenge(null)}
          onExpired={() => setChallenge(null)}
          onResent={(value) => setChallenge({ ...challenge, value })}
          onProblem={handleProblem}
          onDone={() => {
            const decided = challenge.input.kind;
            setChallenge(null);
            done(decided);
          }}
        />
      ) : null}
    </SettingsCard>
  );
}
