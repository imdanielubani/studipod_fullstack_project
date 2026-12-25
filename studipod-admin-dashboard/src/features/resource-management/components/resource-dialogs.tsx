'use client';

import { CheckCircle2, EyeOff, PencilLine, RotateCcw } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { isApiError } from '@/services/http/api-error';

import {
  RESOURCE_ERROR_CODES as CODES,
  RESOURCE_LIMITS as LIMITS,
  type ResourceReport,
  type ResourceRow,
} from '../api/contract';
import { useChangeResource } from '../api/queries';
import { REASON_LABELS } from '../lib/format';

/**
 * Remove or restore, with a required reason that the audit log keeps. Removing hides the
 * resource from candidates; the person who added it still sees it, marked removed.
 */
export function RemoveRestoreDialog({
  action,
  resource,
  onClose,
}: {
  action: 'remove' | 'restore';
  resource: Pick<ResourceRow, 'id' | 'title'>;
  onClose: () => void;
}) {
  const change = useChangeResource();
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isRemove = action === 'remove';
  const isPending = change.isPending;
  const tooShort = reason.trim().length < LIMITS.reasonMin;
  const reasonError =
    hasTried && tooShort ? `Enter a reason of at least ${LIMITS.reasonMin} characters.` : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (tooShort) return;
    change.mutate(
      { kind: action, id: resource.id, reason: reason.trim() },
      {
        onSuccess: () => {
          notify.success({
            id: `resource-${action}`,
            title: isRemove ? `${resource.title} is removed` : `${resource.title} is live again`,
            description: isRemove
              ? 'Candidates no longer see it.'
              : 'Candidates can see and download it again.',
          });
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CODES.invalidState) {
            return setProblem(
              isRemove
                ? 'This resource is already removed. Close this to see it.'
                : 'This resource is live already. Close this to see it.',
            );
          }
          if (isApiError(error) && error.status === 404) {
            return setProblem('This resource no longer exists.');
          }
          notifyRequestFailure(error);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={isRemove ? EyeOff : RotateCcw}
      tone={isRemove ? 'danger' : 'brand'}
      title={isRemove ? `Remove ${resource.title}?` : `Restore ${resource.title}?`}
      description={
        isRemove
          ? 'It leaves the Resource library for every candidate. You can restore it later.'
          : 'It shows in the Resource library again straight away.'
      }
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={isRemove ? 'danger' : 'primary'}
            isLoading={isPending}
            loadingLabel={isRemove ? 'Removing…' : 'Restoring…'}
          >
            {isRemove ? 'Remove resource' : 'Restore resource'}
          </Button>
        </>
      }
    >
      <EffectList
        title="What will happen"
        tone={isRemove ? 'danger' : 'neutral'}
        items={
          isRemove
            ? [
                'Candidates can’t find, open or download it',
                'The person who added it sees it marked removed',
                'The file and download history are kept',
              ]
            : ['Candidates can find and download it again', 'Its download history carries on']
        }
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={LIMITS.reasonMax}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={reasonError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}

/** Changes the title and description. */
export function EditResourceDialog({
  resource,
  onClose,
}: {
  resource: Pick<ResourceRow, 'id' | 'title' | 'description'>;
  onClose: () => void;
}) {
  const change = useChangeResource();
  const [title, setTitle] = useState(resource.title);
  const [description, setDescription] = useState(resource.description);
  const [hasTried, setHasTried] = useState(false);
  const isPending = change.isPending;
  const trimmed = title.trim();
  const titleError =
    hasTried && (trimmed.length < LIMITS.titleMin || trimmed.length > LIMITS.titleMax)
      ? `Enter a title of ${LIMITS.titleMin} to ${LIMITS.titleMax} characters.`
      : null;

  const submit = () => {
    setHasTried(true);
    if (trimmed.length < LIMITS.titleMin || trimmed.length > LIMITS.titleMax) return;
    change.mutate(
      { kind: 'edit', id: resource.id, edit: { title: trimmed, description: description.trim() } },
      {
        onSuccess: () => {
          notify.success({ id: 'resource-edit', title: 'Changes saved', description: trimmed });
          onClose();
        },
        onError: notifyRequestFailure,
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={PencilLine}
      tone="brand"
      title="Edit resource"
      description="Candidates see the new title and description straight away."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingLabel="Saving…">
            Save changes
          </Button>
        </>
      }
    >
      <TextField
        label="Title"
        value={title}
        maxLength={LIMITS.titleMax}
        onChange={(event) => setTitle(event.target.value)}
        error={titleError}
        disabled={isPending}
      />
      <TextAreaField
        label="Description"
        value={description}
        maxLength={LIMITS.descriptionMax}
        onChange={(event) => setDescription(event.target.value)}
        disabled={isPending}
        className="[&_textarea]:h-28"
      />
    </DialogFrame>
  );
}

/** Closes an open report with a note of what was done. */
export function ResolveReportDialog({
  resource,
  report,
  onClose,
}: {
  resource: Pick<ResourceRow, 'id' | 'title'>;
  report: ResourceReport;
  onClose: () => void;
}) {
  const change = useChangeResource();
  const [note, setNote] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isPending = change.isPending;
  const noteError = hasTried && !note.trim() ? 'Enter a note before you resolve it.' : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!note.trim()) return;
    change.mutate(
      { kind: 'resolve', id: resource.id, reportId: report.id, note: note.trim() },
      {
        onSuccess: () => {
          notify.success({
            id: 'resource-report-resolved',
            title: 'Report resolved',
            description: `${report.reporter.fullName}’s report about ${resource.title} is closed.`,
          });
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CODES.alreadyResolved) {
            return setProblem('Someone already resolved this report. Close this to see it.');
          }
          notifyRequestFailure(error);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={CheckCircle2}
      tone="brand"
      title="Resolve this report?"
      description={`${REASON_LABELS[report.reason]}, reported by ${report.reporter.fullName}. To hide the resource too, remove it separately.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingLabel="Resolving…">
            Resolve report
          </Button>
        </>
      }
    >
      <TextAreaField
        label="Note (required)"
        value={note}
        maxLength={LIMITS.noteMax}
        onChange={(event) => setNote(event.target.value)}
        helper="What you did or found. Kept with the report, never shown to candidates."
        error={noteError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
