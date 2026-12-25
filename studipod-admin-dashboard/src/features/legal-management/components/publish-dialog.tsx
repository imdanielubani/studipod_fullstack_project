'use client';

import { Check, Send } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { EmailCodeDialog } from '@/features/moderation-management/components/code-dialog';
import { cn } from '@/lib/utils';

import { LEGAL_LIMITS, type LegalChallenge, type LegalDetail } from '../api/contract';
import { useConfirmLegalPublish, useResendLegalCode, useStartLegalPublish } from '../api/queries';
import { legalProblem } from '../lib/errors';

/** Publishing: an optional note (and "Let users know" for Terms and Privacy), then the code. */
export function PublishDialog({
  detail,
  onClose,
  onPublished,
  onConflict,
}: {
  detail: LegalDetail;
  onClose: () => void;
  onPublished: (detail: LegalDetail) => void;
  /** The draft changed meanwhile, or there is nothing new to publish. */
  onConflict: (error: unknown) => void;
}) {
  const [note, setNote] = useState('');
  const [notifyUsers, setNotifyUsers] = useState(false);
  const [challenge, setChallenge] = useState<LegalChallenge | null>(null);
  const start = useStartLegalPublish();
  const confirm = useConfirmLegalPublish();
  const resend = useResendLegalCode();
  const nextVersion = (detail.publishedVersion ?? 0) + 1;
  const phrase = `publishing version ${nextVersion} of the ${detail.draft.title}`;

  const handleProblem = (error: unknown): boolean => {
    const problem = legalProblem(error);
    if (!problem) return false;
    notify.warning({ id: 'legal-problem', title: 'This can’t be published', description: problem });
    onConflict(error);
    onClose();
    return true;
  };

  const submit = () => {
    start.mutate(
      {
        key: detail.key,
        input: {
          revision: detail.draft.revision,
          note: note.trim() || undefined,
          notifyUsers: detail.canNotifyUsers ? notifyUsers : undefined,
        },
      },
      {
        onSuccess: setChallenge,
        onError: (error) => {
          if (!handleProblem(error)) notifyRequestFailure(error);
        },
      },
    );
  };

  if (challenge) {
    return (
      <EmailCodeDialog<LegalDetail, LegalChallenge>
        challenge={challenge}
        phrase={phrase}
        confirmLabel={`Publish version ${nextVersion}`}
        pendingLabel="Publishing…"
        toastPrefix="legal"
        confirm={(code, callbacks) =>
          confirm.mutate({ challengeId: challenge.challengeId, code }, callbacks)
        }
        isConfirming={confirm.isPending}
        resend={(callbacks) => resend.mutate(challenge.challengeId, callbacks)}
        isResending={resend.isPending}
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onExpired={() => setChallenge(null)}
        onResent={setChallenge}
        onDone={(published) => {
          notify.success({
            title: `${published.draft.title} published`,
            description: notifyUsers
              ? `Candidates read version ${nextVersion} now. We’ll email and notify them.`
              : `Candidates read version ${nextVersion} now.`,
          });
          onPublished(published);
        }}
        onProblem={(_code, error) => handleProblem(error)}
      />
    );
  }

  return (
    <DialogFrame
      open
      onClose={start.isPending ? undefined : onClose}
      icon={Send}
      tone="brand"
      size="md"
      title={`Publish version ${nextVersion}?`}
      description={`Candidates will read this ${detail.draft.title} straight away, and every earlier version stays in the history. We’ll email you a code to confirm.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={start.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={start.isPending} loadingLabel="Sending code…">
            Continue
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextAreaField
          label="What changed (optional)"
          helper="Kept in the version history for other administrators."
          value={note}
          maxLength={LEGAL_LIMITS.noteMax}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
        />
        {detail.canNotifyUsers ? (
          <label
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors duration-150 ease-out',
              notifyUsers ? 'border-focus bg-brand-soft/60' : 'border-line hover:bg-canvas',
            )}
          >
            <input
              type="checkbox"
              className="peer sr-only"
              checked={notifyUsers}
              onChange={(event) => setNotifyUsers(event.target.checked)}
            />
            <span
              aria-hidden
              className={cn(
                'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded border transition-colors duration-150 ease-out peer-focus-visible:shadow-focus',
                notifyUsers
                  ? 'border-action bg-action text-on-brand'
                  : 'border-line-strong bg-surface',
              )}
            >
              {notifyUsers ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-body-sm font-medium text-fg">Let users know</span>
              <span className="text-caption text-fg-secondary">
                Every candidate gets an email and a notification saying the {detail.draft.title}{' '}
                changed.
              </span>
            </span>
          </label>
        ) : null}
      </div>
    </DialogFrame>
  );
}
