'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Clock, Download, ExternalLink, Eye, FileText, Lock, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_ERROR_CODES as CODES,
  MODERATION_LIMITS,
  type CaseDetail,
  type ModerationChallenge,
  type ReportedFile,
} from '../../api/contract';
import {
  moderationKeys,
  useCaseMessages,
  useEndMessageAccess,
  useRequestMessageAccess,
} from '../../api/queries';
import {
  formatCountdown,
  formatFullDay,
  formatWhen,
  formatWhenInSentence,
  plural,
} from '../../lib/format';
import { CodeDialog, CodeNote } from '../code-dialog';
import { SettingsCard } from '../moderation-ui';

const SECOND_MS = 1000;
/** The countdown turns red in the last five minutes. */
const LOW_TIME_MS = 5 * 60 * SECOND_MS;

type Step = { kind: 'reason' } | { kind: 'code'; challenge: ModerationChallenge };

/** "3 reported messages" or "1 reported message". */
export const messagesLabel = (count: number) => plural(count, 'reported message');

/**
 * Asking for private messages: a reason, then the emailed code. Super Admins are
 * told, and the access lasts 30 minutes for the reported messages only.
 */
export function AskAccessFlow({ item, onClose }: { item: CaseDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const request = useRequestMessageAccess();
  const [step, setStep] = useState<Step>({ kind: 'reason' });
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const count = item.evidence.messages?.count ?? 0;
  const trimmed = reason.trim();
  const reasonError = !hasTried
    ? null
    : !trimmed
      ? 'Enter a reason before you continue.'
      : trimmed.length < MODERATION_LIMITS.reasonMin
        ? 'Add a few more words.'
        : null;

  if (step.kind === 'code') {
    return (
      <CodeDialog
        challenge={step.challenge}
        phrase={`opening messages on ${item.number}`}
        confirmLabel="Open messages"
        pendingLabel="Opening…"
        onBack={() => setStep({ kind: 'reason' })}
        onClose={onClose}
        onExpired={() => setStep({ kind: 'reason' })}
        onResent={(challenge) => setStep({ kind: 'code', challenge })}
        onDone={() => {
          void queryClient.invalidateQueries({ queryKey: moderationKeys.case(item.id) });
          notify.warning({
            id: 'moderation-access-open',
            title: 'Messages open for 30 minutes',
            description: 'Super Admins were told. Everything you open is recorded.',
          });
          onClose();
        }}
      />
    );
  }

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!trimmed || trimmed.length < MODERATION_LIMITS.reasonMin) return;
    request.mutate(
      { id: item.id, reason: trimmed },
      {
        onSuccess: ({ challenge }) => setStep({ kind: 'code', challenge }),
        onError: (failure) => {
          if (
            isApiError(failure) &&
            (failure.status === 403 || failure.code === CODES.notAllowed)
          ) {
            setProblem('Your role doesn’t include reading private messages.');
            return;
          }
          if (isApiError(failure) && failure.status === 409) {
            setProblem(
              'These messages can’t be opened now. Close this and check the report again.',
            );
            return;
          }
          if (isApiError(failure) && failure.status >= 400 && failure.status < 500) {
            notifyRequestFailure(failure);
            return;
          }
          setProblem('We couldn’t send the code. Nothing was opened. Try again.');
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={request.isPending ? undefined : onClose}
      icon={Eye}
      tone="warning"
      title={`Ask to see ${messagesLabel(count)}?`}
      description={`${item.number}. Only ${count === 1 ? 'this message' : 'these messages'}, for 30 minutes.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={request.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={request.isPending} loadingLabel="Sending code…">
            Continue
          </Button>
        </>
      }
    >
      <EffectList
        title="What will happen"
        items={[
          'Super Admins are told now.',
          'Every message you open is recorded.',
          'You can’t copy or share the text. Photos and PDFs can be downloaded while access lasts.',
        ]}
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={MODERATION_LIMITS.reason}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log."
        error={reasonError}
        disabled={request.isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="error" title={problem} /> : null}
      <CodeNote />
    </DialogFrame>
  );
}

/** The role can't open private messages. */
export function NoMessagesPermissionDialog({ onClose }: { onClose: () => void }) {
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={TriangleAlert}
      tone="warning"
      size="sm"
      isAlert
      title="You can’t open private messages"
      description="Your role doesn’t include it. A Super Admin can review this report instead."
      footer={<Button onClick={onClose}>Close</Button>}
    />
  );
}

/** Seconds left until `expiresAt`, ticking every second. */
function useTimeLeft(expiresAt: string): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Date.parse(expiresAt) - now;
  useEffect(() => {
    if (left <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => clearInterval(timer);
  }, [left]);
  return Math.max(0, left);
}

/**
 * The reported messages while access is open: a countdown, End access, and a
 * watermark with the reader's name. Text can't be selected.
 */
export function OpenMessages({
  item,
  index = 0,
  onTimeUp,
}: {
  item: CaseDetail;
  index?: number;
  /** The 30 minutes ran out (or the grant ended elsewhere). */
  onTimeUp: () => void;
}) {
  const queryClient = useQueryClient();
  const administrator = useDisplayedSession().administrator;
  const reader = administrator ? `${administrator.firstName} ${administrator.lastName}` : 'Admin';
  const expiresAt = item.access?.expiresAt ?? new Date(0).toISOString();
  const left = useTimeLeft(expiresAt);
  const isOver = left <= 0;
  const [hasEnded, setHasEnded] = useState(false);
  const messages = useCaseMessages(item.id, !isOver && !hasEnded);
  const end = useEndMessageAccess();
  const [isEnding, setIsEnding] = useState(false);
  const watermark = `${reader} · ${item.number} · ${formatFullDay(new Date().toISOString())}`;
  const accessEnded = isApiError(messages.error) && messages.error.code === CODES.accessRequired;

  useEffect(() => {
    if (hasEnded || (!isOver && !accessEnded)) return;
    onTimeUp();
    queryClient.removeQueries({ queryKey: moderationKeys.messages(item.id) });
    void queryClient.invalidateQueries({ queryKey: moderationKeys.case(item.id) });
  }, [hasEnded, isOver, accessEnded, item.id, queryClient, onTimeUp]);

  const endNow = () =>
    end.mutate(item.id, {
      onSuccess: () => {
        setHasEnded(true);
        setIsEnding(false);
        notify.success({
          id: 'moderation-access-ended',
          title: 'Access ended',
          description: 'The messages are hidden again.',
        });
      },
      onError: (failure) => notifyRequestFailure(failure),
    });

  return (
    <>
      <Alert tone="warning" title="You’re reading private messages">
        This is recorded. Only the {messagesLabel(item.evidence.messages?.count ?? 0)} are shown,
        and you can’t copy the text. Download photos and PDFs only when the review needs them.
      </Alert>
      <SettingsCard
        index={index}
        title={messagesLabel(item.evidence.messages?.count ?? 0)}
        action={
          <div className="flex items-center gap-3">
            <Badge tone={left < LOW_TIME_MS ? 'danger' : 'warning'} showDot>
              <span className="tabular-nums" aria-live="off">
                {formatCountdown(left)} left
              </span>
            </Badge>
            <Button variant="secondary" onClick={() => setIsEnding(true)}>
              End access
            </Button>
          </div>
        }
      >
        {messages.isPending ? (
          <div className="flex flex-col gap-3" aria-busy>
            <p role="status" className="sr-only">
              Loading the messages…
            </p>
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : messages.isError && !accessEnded ? (
          <Alert tone="error" title="We couldn’t load the messages">
            <Button variant="secondary" onClick={() => void messages.refetch()}>
              Try again
            </Button>
          </Alert>
        ) : (
          <ol
            className="flex flex-col gap-3 select-none"
            onCopy={(event) => event.preventDefault()}
            onContextMenu={(event) => event.preventDefault()}
          >
            {(messages.data?.messages ?? []).map((message) => (
              <li
                key={message.id}
                className="relative overflow-hidden rounded-lg bg-canvas px-4 py-3 motion-safe:animate-in motion-safe:duration-300 motion-safe:slide-in-from-bottom-1"
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-body-md font-medium whitespace-nowrap text-fg/[0.07]"
                >
                  {watermark}
                </span>
                <div className="relative flex items-baseline justify-between gap-3">
                  <p className="text-caption font-medium text-fg">{message.from.fullName}</p>
                  <p className="shrink-0 text-caption text-fg-secondary">
                    {formatWhen(message.at)}
                  </p>
                </div>
                {message.text === null ? (
                  <p className="relative mt-1 text-body-sm text-fg-tertiary">
                    Removed by StudiPod.
                  </p>
                ) : message.text ? (
                  <p className="relative mt-1 text-body-sm break-words text-fg">{message.text}</p>
                ) : null}
                {message.attachment ? <ReportedFileView file={message.attachment} /> : null}
                {message.deletedBySenderAt || message.editedAt ? (
                  <div className="relative mt-2 flex flex-wrap gap-1.5">
                    {message.deletedBySenderAt ? (
                      <Badge tone="warning">
                        Deleted by the sender {formatWhenInSentence(message.deletedBySenderAt)}
                      </Badge>
                    ) : null}
                    {message.editedAt ? (
                      <Badge tone="neutral">Edited {formatWhenInSentence(message.editedAt)}</Badge>
                    ) : null}
                  </div>
                ) : null}
                {message.earlierVersions.length > 0 ? (
                  <div className="relative mt-2 border-l-2 border-line pl-3">
                    <p className="text-caption font-medium text-fg-secondary">
                      {message.earlierVersions.length === 1
                        ? 'Earlier version'
                        : 'Earlier versions'}
                    </p>
                    <ol className="mt-1 flex flex-col gap-1.5">
                      {message.earlierVersions.map((version) => (
                        <li
                          key={version.replacedAt}
                          className="text-body-sm break-words text-fg-secondary"
                        >
                          <span className="text-fg">“{version.text}”</span>
                          <span className="text-caption text-fg-tertiary">
                            {' '}
                            · replaced {formatWhenInSentence(version.replacedAt)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </SettingsCard>

      {isEnding ? (
        <DialogFrame
          open
          onClose={end.isPending ? undefined : () => setIsEnding(false)}
          icon={Lock}
          tone="neutral"
          size="sm"
          title="End access now?"
          description="The messages are hidden again. You’d need a new reason and code to reopen them."
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setIsEnding(false)}
                disabled={end.isPending}
              >
                Keep reading
              </Button>
              <Button isLoading={end.isPending} loadingLabel="Ending…" onClick={endNow}>
                End access
              </Button>
            </>
          }
        />
      ) : null}
    </>
  );
}

/** After the 30 minutes: the messages are hidden again. */
export function TimeUpDialog({
  onClose,
  onAskAgain,
}: {
  onClose: () => void;
  onAskAgain: () => void;
}) {
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Clock}
      tone="warning"
      size="sm"
      isAlert
      title="Your 30 minutes are over"
      description="The messages are hidden again. Ask for access if you still need them."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={onAskAgain}>Ask again</Button>
        </>
      }
    />
  );
}

/** "184 KB", "3.4 MB". */
function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const FILE_ACTION =
  'inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-caption font-medium text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none';

/**
 * Saves the file under its name. Uses the API's download link, or the plain link with the
 * download attribute when there's none. Both stop working when message access ends.
 */
export function FileDownload({ file, url }: { file: ReportedFile; url: string }) {
  return (
    <a
      href={file.downloadUrl ?? url}
      download={file.name}
      aria-label={`Download ${file.name}`}
      className={FILE_ACTION}
    >
      <Download aria-hidden className="size-3.5 shrink-0 text-fg-secondary" />
      Download
    </a>
  );
}

/**
 * A reported message's photo (shown inline, not draggable) or PDF, each with Open (a new
 * tab) and Download. Links are short-lived: they stop working when message access ends.
 */
export function ReportedFileView({ file }: { file: ReportedFile }) {
  if (!file.url) {
    return (
      <p className="relative mt-2 text-caption text-fg-tertiary">
        {file.kind === 'image' ? 'Photo' : 'PDF'} “{file.name}” can’t be shown right now.
      </p>
    );
  }
  if (file.kind === 'image') {
    return (
      <div className="relative mt-2 flex flex-col items-start gap-2 motion-safe:animate-in motion-safe:duration-300 motion-safe:slide-in-from-bottom-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
        <img
          src={file.url}
          alt={`Photo sent with the message: ${file.name}`}
          draggable={false}
          className="max-h-72 w-auto max-w-full rounded-md border border-line object-contain"
        />
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${file.name}`}
            className={FILE_ACTION}
          >
            <ExternalLink aria-hidden className="size-3.5 shrink-0 text-fg-secondary" />
            Open
          </a>
          <FileDownload file={file} url={file.url} />
        </div>
      </div>
    );
  }
  return (
    <div className="relative mt-2 flex max-w-full flex-wrap items-center gap-2 motion-safe:animate-in motion-safe:duration-300 motion-safe:slide-in-from-bottom-1">
      <a
        href={file.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${file.name}`}
        className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-body-sm text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
      >
        <FileText aria-hidden className="size-4 shrink-0 text-fg-secondary" />
        <span className="truncate">{file.name}</span>
        <span className="shrink-0 text-caption text-fg-secondary">
          PDF · {fileSize(file.sizeBytes)}
        </span>
      </a>
      <FileDownload file={file} url={file.url} />
    </div>
  );
}
