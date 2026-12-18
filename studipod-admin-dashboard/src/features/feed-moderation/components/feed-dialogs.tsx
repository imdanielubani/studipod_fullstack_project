'use client';

import { SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { isApiError } from '@/services/http/api-error';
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

import {
  FEED_ERROR_CODES,
  FEED_LIMITS,
  PAUSE_DAYS,
  type FeedChange,
  type PauseDays,
} from '../api/contract';
import { useConfirmFeedChange, useFeedChange, useResendFeedCode } from '../api/queries';
import { formatLongDay, pauseEnd } from '../lib/time';

export const REASON_HELPER = 'Recorded in the activity log with your name.';

/** What the popup asks for, beyond the reason. */
export type DialogInput = { reason: string; days: PauseDays; until: string; title: string };

/** One action's popup: its words, what it asks for, and the change it makes. */
export type ActionDialogSpec = {
  icon: LucideIcon;
  tone: DialogTone;
  title: string;
  description: ReactNode;
  /** False for popups without a reason (turn off comments, ask for a description). */
  needsReason: boolean;
  reasonPlaceholder?: string;
  /** A pause length: one select ("7 days, until Tue 22 Dec 2026"), or a select and the end date. */
  pause?: 'combined' | 'split';
  /** Fields of the popup itself, above the reason (the Decide popup's choices). */
  extra?: ReactNode;
  /** A new end date for a pause (ISO). */
  changeEnd?: string;
  /** Renaming a collection: its title now, and the longest a title can be. */
  newTitle?: { current: string; max: number };
  /** The server's own words explain a conflict (a collection title already in use). */
  explainsConflicts?: boolean;
  /** Confirmed with a code emailed to the administrator. */
  codePhrase?: string;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive: boolean;
  change: (input: DialogInput) => FeedChange;
  toast: (input: DialogInput) => { title: string; description: string };
};

const DEFAULT_DAYS: PauseDays = 7;
/** When a change asks for a code the popup didn't expect (it shouldn't happen). */
const FALLBACK_PHRASE = 'this change';

/** A pause can end at most this many days ahead (the server allows a year from now). */
const MAX_PAUSE_DAYS = 364;

/** "2026-12-17" in the administrator's own time zone, as date inputs use. */
const toDateInput = (date: Date) => format(date, 'yyyy-MM-dd');
const fromDateInput = (value: string) => new Date(`${value}T12:00:00`).toISOString();

const PROBLEMS: Record<string, { title: string; description: string }> = {
  [FEED_ERROR_CODES.notFound]: {
    title: 'This item no longer exists',
    description: 'Its author may have deleted it. Nothing was changed.',
  },
  [FEED_ERROR_CODES.invalidState]: {
    title: 'This item has already changed',
    description: 'Another admin got there first. The list now shows where it stands.',
  },
  [FEED_ERROR_CODES.alreadyDecided]: {
    title: 'A decision was already made',
    description: 'Another admin decided on it first. Open it to see the decision.',
  },
  [FEED_ERROR_CODES.notAllowed]: {
    title: 'You can’t make this change',
    description: 'Your role doesn’t include it. Ask a Super Admin if you need it.',
  },
};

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
  const confirmCode = useConfirmFeedChange();
  const resendCode = useResendFeedCode();
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<PauseDays>(DEFAULT_DAYS);
  const [until, setUntil] = useState(spec.changeEnd ? toDateInput(new Date(spec.changeEnd)) : '');
  const [title, setTitle] = useState('');
  const [titleTaken, setTitleTaken] = useState<string | null>(null);
  const [hasTried, setHasTried] = useState(false);
  const [challenge, setChallenge] = useState<EmailChallenge | null>(null);

  const trimmed = reason.trim();
  const reasonError =
    hasTried && spec.needsReason && !trimmed ? 'Enter a reason before you continue.' : null;
  const today = toDateInput(new Date());
  const latest = toDateInput(addDays(new Date(), MAX_PAUSE_DAYS));
  const isUntilValid = Boolean(until) && until > today && until <= latest;
  const untilError =
    hasTried && spec.changeEnd !== undefined && !isUntilValid
      ? until > latest
        ? 'Choose a date within a year.'
        : 'Choose a date after today.'
      : null;
  const newTitle = title.trim().replace(/\s+/g, ' ');
  const titleError =
    (hasTried && spec.newTitle ? titleProblem(newTitle, spec.newTitle.current) : null) ??
    titleTaken;
  const input: DialogInput = {
    title: newTitle,
    reason: trimmed,
    days,
    until: spec.changeEnd !== undefined && until ? fromDateInput(until) : pauseEnd(days),
  };

  /** Someone else changed it, it's gone, or the role can't: say so and close. */
  const handleProblem = (error: unknown): boolean => {
    if (
      spec.newTitle &&
      isApiError(error) &&
      (error.code === FEED_ERROR_CODES.invalidState ||
        error.fieldErrors.some((field) => field.field === 'title'))
    ) {
      setTitleTaken(
        error.code === FEED_ERROR_CODES.invalidState
          ? error.message
          : 'Enter a title that is different from the one now.',
      );
      return true;
    }
    if (
      spec.explainsConflicts &&
      isApiError(error) &&
      error.code === FEED_ERROR_CODES.invalidState
    ) {
      notify.warning({
        id: 'feed-problem',
        title: 'We couldn’t make this change',
        description: error.message,
      });
      onClose();
      return true;
    }
    const problem = isApiError(error) ? PROBLEMS[error.code] : undefined;
    if (!problem) return false;
    notify.warning({ id: 'feed-problem', ...problem });
    onClose();
    return true;
  };

  const finish = () => {
    notify.success({ id: `feed-${spec.confirmLabel}`, ...spec.toast(input) });
    onDone?.();
    onClose();
  };

  const submit = () => {
    setHasTried(true);
    if (spec.needsReason && !trimmed) return;
    if (spec.changeEnd !== undefined && !isUntilValid) return;
    if (spec.newTitle && titleProblem(newTitle, spec.newTitle.current)) return;
    change.mutate(spec.change(input), {
      onSuccess: (response) => {
        if ('challenge' in response) setChallenge(response.challenge);
        else finish();
      },
      onError: (error) => {
        if (!handleProblem(error)) notifyRequestFailure(error);
      },
    });
  };

  if (challenge) {
    return (
      <EmailCodeDialog
        challenge={challenge}
        phrase={spec.codePhrase ?? FALLBACK_PHRASE}
        confirmLabel={spec.confirmLabel}
        pendingLabel={spec.pendingLabel}
        isDestructive={spec.isDestructive}
        toastPrefix="feed"
        confirm={(code, callbacks) =>
          confirmCode.mutate({ challengeId: challenge.challengeId, code }, callbacks)
        }
        isConfirming={confirmCode.isPending}
        resend={(callbacks) => resendCode.mutate(challenge.challengeId, callbacks)}
        isResending={resendCode.isPending}
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onExpired={() => setChallenge(null)}
        onResent={setChallenge}
        onDone={finish}
        onProblem={(_code, error) => handleProblem(error)}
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
          max={latest}
          value={until}
          onChange={(event) => setUntil(event.target.value)}
          helper={until ? formatLongDay(fromDateInput(until)) : undefined}
          error={untilError ?? undefined}
        />
      ) : null}
      {spec.newTitle ? (
        <TextField
          label="New title"
          value={title}
          maxLength={spec.newTitle.max}
          placeholder="A neutral title, such as Revision notes"
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleTaken(null);
          }}
          helper={`Now “${spec.newTitle.current}”. Up to ${spec.newTitle.max} characters.`}
          error={titleError ?? undefined}
          disabled={isPending}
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

/** What is wrong with a new collection title, or null. */
function titleProblem(title: string, current: string): string | null {
  if (!title) return 'Enter a new title before you continue.';
  if (title === current) return 'Enter a title that is different from the one now.';
  return null;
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
