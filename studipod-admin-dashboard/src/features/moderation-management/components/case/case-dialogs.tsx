'use client';

import { ArrowUpRight, CheckCircle2, CornerUpLeft, UserPlus } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { MODERATION_LIMITS, type CaseDetail } from '../../api/contract';
import {
  useAssignCase,
  useAssignees,
  useCloseCase,
  useEscalateCase,
  useSendBackCase,
} from '../../api/queries';
import { decisionLabel, formatWhenInSentence, plural, reasonLabel } from '../../lib/format';
import { initialsOf } from '../moderation-ui';

/** "Something changed" problems the backend reports, as a sentence. */
function problemOf(error: unknown): string | null {
  if (!isApiError(error)) return null;
  if (error.code === 'moderation.invalid_state' || error.status === 409) {
    return 'This report changed since you opened it. Close this and check it again.';
  }
  if (error.code === 'moderation.not_allowed' || error.status === 403) {
    return 'Your role can’t do this. A Super Admin can.';
  }
  return null;
}

/** Reason text between the limits, or the message to show. */
function textProblem(text: string, missing: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return missing;
  if (trimmed.length < MODERATION_LIMITS.reasonMin) return 'Add a few more words.';
  return null;
}

/** Choose who handles a report. */
export function AssignDialog({
  item,
  adminId,
  onClose,
}: {
  item: CaseDetail;
  adminId: string | null;
  onClose: () => void;
}) {
  const assignees = useAssignees();
  const assign = useAssignCase();
  const [chosen, setChosen] = useState<string | null>(item.assignee?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const options = assignees.data ?? [];

  const submit = () => {
    if (!chosen) {
      setError('Choose who handles it.');
      return;
    }
    setProblem(null);
    assign.mutate(
      { id: item.id, administratorId: chosen },
      {
        onSuccess: (next) => {
          notify.success({
            id: 'moderation-assigned',
            title: `${item.number} assigned to ${next.assignee?.fullName ?? 'them'}`,
            description: 'They’ll see it under Handled by me.',
          });
          onClose();
        },
        onError: (failure) => {
          const text = problemOf(failure);
          if (text) setProblem(text);
          else notifyRequestFailure(failure);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={assign.isPending ? undefined : onClose}
      icon={UserPlus}
      tone="brand"
      size="sm"
      title={`Assign ${item.number}`}
      description={`${reasonLabel(item.reason)}, ${item.subject.fullName}. Due ${formatWhenInSentence(item.dueAt)}.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={assign.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={assign.isPending} loadingLabel="Assigning…">
            Assign
          </Button>
        </>
      }
    >
      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={error ? 'assign-error' : undefined}
      >
        <legend className="sr-only">Who handles it</legend>
        {assignees.isPending ? (
          <p className="text-body-sm text-fg-secondary">Loading administrators…</p>
        ) : options.length === 0 ? (
          <p className="text-body-sm text-fg-secondary">
            No one else can handle reports yet. Ask a Super Admin to give someone moderation.manage.
          </p>
        ) : (
          options.map((admin) => (
            <label
              key={admin.id}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors',
                chosen === admin.id ? 'border-focus bg-brand-soft' : 'border-line hover:bg-canvas',
              )}
            >
              <input
                type="radio"
                name="assignee"
                value={admin.id}
                checked={chosen === admin.id}
                onChange={() => {
                  setChosen(admin.id);
                  setError(null);
                }}
                className="size-4 accent-[var(--sp-action-primary)]"
              />
              <span
                aria-hidden
                className="grid size-8 place-items-center rounded-full bg-brand-soft text-caption font-medium text-link"
              >
                {initialsOf(admin.fullName)}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body-sm font-medium text-fg">{admin.fullName}</span>
                {admin.id === adminId ? (
                  <span className="text-caption text-fg-secondary">You</span>
                ) : null}
              </span>
            </label>
          ))
        )}
        {error ? (
          <p id="assign-error" className="text-caption text-danger-fg">
            {error}
          </p>
        ) : null}
      </fieldset>
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}

/** Assign the report to the signed-in administrator, at once. */
export function useAssignToMe(id: string, number: string, adminId: string | null) {
  const assign = useAssignCase();
  return {
    isPending: assign.isPending,
    run: () => {
      if (!adminId) return;
      assign.mutate(
        { id, administratorId: adminId },
        {
          onSuccess: () =>
            notify.success({
              id: 'moderation-assigned',
              title: `${number} is yours`,
              description: 'It’s under review now.',
            }),
          onError: (failure) => notifyRequestFailure(failure),
        },
      );
    },
  };
}

function ReasonDialog({
  icon,
  title,
  description,
  effects,
  label,
  missing,
  confirmLabel,
  pendingLabel,
  isPending,
  problem,
  onClose,
  onConfirm,
}: {
  icon: typeof ArrowUpRight;
  title: string;
  description: string;
  effects?: string[];
  label: string;
  missing: string;
  confirmLabel: string;
  pendingLabel: string;
  isPending: boolean;
  problem: string | null;
  onClose: () => void;
  onConfirm: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const error = hasTried ? textProblem(text, missing) : null;
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={icon}
      tone="brand"
      title={title}
      description={description}
      onSubmit={() => {
        setHasTried(true);
        if (textProblem(text, missing)) return;
        onConfirm(text.trim());
      }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingLabel={pendingLabel}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {effects ? <EffectList title="What will happen" items={effects} /> : null}
      <TextAreaField
        label={label}
        value={text}
        maxLength={MODERATION_LIMITS.reason}
        onChange={(event) => setText(event.target.value)}
        helper="Recorded in the audit log."
        error={error}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}

export function EscalateDialog({ item, onClose }: { item: CaseDetail; onClose: () => void }) {
  const escalate = useEscalateCase();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <ReasonDialog
      icon={ArrowUpRight}
      title={`Escalate ${item.number}?`}
      description={`${reasonLabel(item.reason)}, ${item.subject.fullName}.`}
      effects={[
        'A Super Admin decides, or sends it back with advice.',
        ...(item.assignee ? [`${item.assignee.fullName} is told.`] : []),
      ]}
      label="Why are you escalating it? (required)"
      missing="Say why before you escalate."
      confirmLabel="Escalate"
      pendingLabel="Escalating…"
      isPending={escalate.isPending}
      problem={problem}
      onClose={onClose}
      onConfirm={(reason) =>
        escalate.mutate(
          { id: item.id, reason },
          {
            onSuccess: () => {
              notify.success({
                id: 'moderation-escalated',
                title: `${item.number} escalated`,
                description: 'Super Admins can decide it or send it back.',
              });
              onClose();
            },
            onError: (failure) => {
              const text = problemOf(failure);
              if (text) setProblem(text);
              else notifyRequestFailure(failure);
            },
          },
        )
      }
    />
  );
}

export function SendBackDialog({ item, onClose }: { item: CaseDetail; onClose: () => void }) {
  const sendBack = useSendBackCase();
  const [problem, setProblem] = useState<string | null>(null);
  const by = item.escalation?.by?.fullName;
  return (
    <ReasonDialog
      icon={CornerUpLeft}
      title={`Send ${item.number} back?`}
      description={by ? `To ${by}, who escalated it.` : 'To the moderator who escalated it.'}
      label="Advice (required)"
      missing="Add advice before you send it back."
      confirmLabel="Send back"
      pendingLabel="Sending…"
      isPending={sendBack.isPending}
      problem={problem}
      onClose={onClose}
      onConfirm={(advice) =>
        sendBack.mutate(
          { id: item.id, advice },
          {
            onSuccess: () => {
              notify.success({
                id: 'moderation-sent-back',
                title: `${item.number} sent back`,
                description: by ? `${by} can decide it now.` : 'A moderator can decide it now.',
              });
              onClose();
            },
            onError: (failure) => {
              const text = problemOf(failure);
              if (text) setProblem(text);
              else notifyRequestFailure(failure);
            },
          },
        )
      }
    />
  );
}

export function CloseDialog({ item, onClose }: { item: CaseDetail; onClose: () => void }) {
  const close = useCloseCase();
  const [problem, setProblem] = useState<string | null>(null);
  const decision = item.decision;
  const effects = [
    item.reportersCount === 0
      ? 'No candidate reported it, so no one else is told.'
      : `${plural(item.reportersCount, 'person', 'people')} who reported it ${item.reportersCount === 1 ? 'is' : 'are'} told it was dealt with.`,
    ...(decision && decision.kind !== 'dismiss'
      ? [`${item.subject.fullName} can appeal within 14 days.`]
      : []),
    'It moves to History.',
  ];
  return (
    <DialogFrame
      open
      onClose={close.isPending ? undefined : onClose}
      icon={CheckCircle2}
      tone="success"
      title={`Close ${item.number}?`}
      description={`${reasonLabel(item.reason)}, ${item.subject.fullName}.${decision ? ` ${decisionLabel(decision)}.` : ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={close.isPending}>
            Cancel
          </Button>
          <Button
            isLoading={close.isPending}
            loadingLabel="Closing…"
            onClick={() =>
              close.mutate(item.id, {
                onSuccess: () => {
                  notify.success({
                    id: 'moderation-closed',
                    title: `${item.number} closed`,
                    description: 'People who reported it were told.',
                  });
                  onClose();
                },
                onError: (failure) => {
                  const text = problemOf(failure);
                  if (text) setProblem(text);
                  else notifyRequestFailure(failure);
                },
              })
            }
          >
            Close report
          </Button>
        </>
      }
    >
      <EffectList title="What will happen" items={effects} />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
