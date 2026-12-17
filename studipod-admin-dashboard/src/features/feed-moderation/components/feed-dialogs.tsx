'use client';

import { SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  type DialogTone,
} from '@/features/examination-management/components/shared/dialogs';
import {
  CodeNote,
  EmailCodeDialog,
  type EmailChallenge,
} from '@/features/moderation-management/components/code-dialog';

import { FEED_LIMITS, PAUSE_DAYS, type FeedChange, type PauseDays } from '../api/contract';
import { useFeedActor, useFeedChange } from '../api/queries';
import { formatLongDay, pauseEnd } from '../lib/time';

export const REASON_HELPER = 'Recorded in the activity log with your name.';

/** What the popup asks for, beyond the reason. */
export type DialogInput = { reason: string; days: PauseDays; until: string };

/** One action's popup: its words, what it asks for, and the change it makes. */
export type ActionDialogSpec = {
  icon: LucideIcon;
  tone: DialogTone;
  title: string;
  description: ReactNode;
  /** False for popups without a reason (approve, turn off comments, ask for a description). */
  needsReason: boolean;
  reasonPlaceholder?: string;
  /** A pause length: one select ("7 days, until Tue 22 Dec 2026"), or a select and the end date. */
  pause?: 'combined' | 'split';
  /** Fields of the popup itself, above the reason (the Decide popup's choices). */
  extra?: ReactNode;
  /** A new end date for a pause (ISO). */
  changeEnd?: string;
  /** Confirmed with a code emailed to the administrator. */
  codePhrase?: string;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive: boolean;
  change: (input: DialogInput) => FeedChange;
  toast: (input: DialogInput) => { title: string; description: string };
};

const DEFAULT_DAYS: PauseDays = 7;
const SECOND_MS = 1000;
const CODE_LIFETIME_MS = 10 * 60 * SECOND_MS;
const RESEND_AFTER_MS = 30 * SECOND_MS;

/** A new code "sent" to the administrator (the feed endpoints will send a real one). */
function newChallenge(maskedEmail: string): EmailChallenge {
  const now = Date.now();
  return {
    challengeId: `feed-${now}`,
    maskedEmail,
    codeExpiresAt: new Date(now + CODE_LIFETIME_MS).toISOString(),
    resendAvailableAt: new Date(now + RESEND_AFTER_MS).toISOString(),
  };
}

const toDateInput = (iso: string) => iso.slice(0, 10);
const fromDateInput = (value: string) => new Date(`${value}T12:00:00`).toISOString();

/** Hide, remove, restore, pause and the rest: a reason when needed, then the emailed code when needed. */
export function FeedActionDialog({
  spec,
  onClose,
  onDone,
}: {
  spec: ActionDialogSpec;
  onClose: () => void;
  onDone?: () => void;
}) {
  const change = useFeedChange();
  const actor = useFeedActor();
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<PauseDays>(DEFAULT_DAYS);
  const [until, setUntil] = useState(spec.changeEnd ? toDateInput(spec.changeEnd) : '');
  const [hasTried, setHasTried] = useState(false);
  const [challenge, setChallenge] = useState<EmailChallenge | null>(null);
  const [isResending, setIsResending] = useState(false);

  const trimmed = reason.trim();
  const reasonError =
    hasTried && spec.needsReason && !trimmed ? 'Enter a reason before you continue.' : null;
  const today = toDateInput(new Date().toISOString());
  const untilError =
    hasTried && spec.changeEnd !== undefined && (!until || until <= today)
      ? 'Choose a date after today.'
      : null;
  const input: DialogInput = {
    reason: trimmed,
    days,
    until: spec.changeEnd !== undefined && until ? fromDateInput(until) : pauseEnd(days),
  };

  const finish = () => {
    notify.success({ id: `feed-${spec.confirmLabel}`, ...spec.toast(input) });
    onDone?.();
    onClose();
  };

  const run = () =>
    change.mutate(spec.change(input), { onSuccess: finish, onError: notifyRequestFailure });

  const submit = () => {
    setHasTried(true);
    if (spec.needsReason && !trimmed) return;
    if (spec.changeEnd !== undefined && (!until || until <= today)) return;
    if (spec.codePhrase) {
      setChallenge(newChallenge(actor.maskedEmail));
      return;
    }
    run();
  };

  if (challenge && spec.codePhrase) {
    return (
      <EmailCodeDialog
        challenge={challenge}
        phrase={spec.codePhrase}
        confirmLabel={spec.confirmLabel}
        pendingLabel={spec.pendingLabel}
        isDestructive={spec.isDestructive}
        toastPrefix="feed"
        confirm={(_code, callbacks) =>
          change.mutate(spec.change(input), {
            onSuccess: (state) => callbacks.onSuccess(state),
            onError: callbacks.onError,
          })
        }
        isConfirming={change.isPending}
        resend={(callbacks) => {
          setIsResending(true);
          setTimeout(() => {
            setIsResending(false);
            callbacks.onSuccess(newChallenge(actor.maskedEmail));
          }, SECOND_MS / 2);
        }}
        isResending={isResending}
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onExpired={() => setChallenge(null)}
        onResent={setChallenge}
        onDone={finish}
      />
    );
  }

  const isPending = change.isPending;
  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={spec.icon}
      tone={spec.tone}
      title={spec.title}
      description={spec.description}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={spec.isDestructive ? 'danger' : 'primary'}
            isLoading={isPending}
            loadingLabel={spec.pendingLabel}
          >
            {spec.confirmLabel}
          </Button>
        </>
      }
    >
      {spec.extra}
      {spec.pause ? <PauseFields layout={spec.pause} days={days} onChange={setDays} /> : null}
      {spec.changeEnd !== undefined ? (
        <TextField
          label="Pause until"
          type="date"
          min={today}
          value={until}
          onChange={(event) => setUntil(event.target.value)}
          helper={until ? formatLongDay(fromDateInput(until)) : undefined}
          error={untilError ?? undefined}
        />
      ) : null}
      {spec.needsReason ? (
        <TextAreaField
          label="Reason"
          value={reason}
          rows={3}
          maxLength={FEED_LIMITS.reason}
          placeholder={spec.reasonPlaceholder}
          onChange={(event) => setReason(event.target.value)}
          helper={REASON_HELPER}
          error={reasonError}
          disabled={isPending}
          className="[&_textarea]:h-24"
        />
      ) : null}
      {spec.codePhrase ? <CodeNote /> : null}
    </DialogFrame>
  );
}

function PauseFields({
  layout,
  days,
  onChange,
}: {
  layout: 'combined' | 'split';
  days: PauseDays;
  onChange: (days: PauseDays) => void;
}) {
  const options = PAUSE_DAYS.map((value) => ({
    value: String(value),
    label:
      layout === 'combined'
        ? `${value} days, until ${formatLongDay(pauseEnd(value))}`
        : `${value} days`,
  }));
  const select = (
    <SelectField
      label="Pause for"
      options={options}
      value={String(days)}
      onChange={(next) => onChange(Number(next) as PauseDays)}
    />
  );
  if (layout === 'combined') return select;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {select}
      <div className="flex flex-col gap-2">
        <span className="text-body-md font-medium text-fg">Ends on</span>
        <p
          aria-live="polite"
          className="flex h-10 items-center rounded-md border border-line bg-subtle px-3 text-body-md text-fg"
        >
          {formatLongDay(pauseEnd(days))}
        </p>
      </div>
    </div>
  );
}

export type FilterField = {
  key: string;
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
};

/** "Filter posts": two choices side by side, applied together. */
export function FeedFiltersDialog({
  title,
  description,
  fields,
  defaults,
  onApply,
  onClose,
}: {
  title: string;
  description: string;
  fields: ReadonlyArray<FilterField>;
  /** What "Clear filters" goes back to. */
  defaults: Readonly<Record<string, string>>;
  onApply: (values: Record<string, string>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, field.value])),
  );
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={SlidersHorizontal}
      tone="brand"
      title={title}
      description={description}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onApply({ ...defaults });
              onClose();
            }}
          >
            Clear filters
          </Button>
          <Button
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            Apply filters
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <SelectField
            key={field.key}
            label={field.label}
            options={field.options}
            value={draft[field.key] ?? ''}
            onChange={(next) => setDraft((current) => ({ ...current, [field.key]: next }))}
          />
        ))}
      </div>
    </DialogFrame>
  );
}
