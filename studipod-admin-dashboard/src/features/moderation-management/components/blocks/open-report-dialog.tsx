'use client';

import { Flag } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_LIMITS,
  SEVERITY_OF_REASON,
  type ModerationPerson,
  type ReasonCategory,
} from '../../api/contract';
import { useReportFromBlock } from '../../api/queries';
import { REASON_CATEGORY_OPTIONS, SEVERITY_BADGES, plural } from '../../lib/format';

/** Open a report about someone blocked by several people; it joins the queue. */
export function OpenReportDialog({
  person,
  blockedBy,
  onClose,
}: {
  person: ModerationPerson;
  blockedBy: number;
  onClose: () => void;
}) {
  const report = useReportFromBlock();
  const [reason, setReason] = useState<ReasonCategory | ''>('');
  const [details, setDetails] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const trimmed = details.trim();
  const reasonError = hasTried && !reason ? 'Choose a reason.' : null;
  const detailsError = !hasTried
    ? null
    : !trimmed
      ? 'Add details before you open the report.'
      : trimmed.length < MODERATION_LIMITS.reasonMin
        ? 'Add a few more words.'
        : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!reason || !trimmed || trimmed.length < MODERATION_LIMITS.reasonMin) return;
    report.mutate(
      { userId: person.id, reasonCategory: reason, details: trimmed },
      {
        onSuccess: (row) => {
          notify.success({
            id: 'moderation-report-opened',
            title: `${row.number} opened`,
            description: `It’s in the moderation queue, about ${person.fullName}.`,
          });
          onClose();
        },
        onError: (failure) => {
          if (isApiError(failure) && failure.status >= 400 && failure.status < 500) {
            notifyRequestFailure(failure);
            return;
          }
          setProblem('We couldn’t open the report. Nothing was saved. Try again.');
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={report.isPending ? undefined : onClose}
      icon={Flag}
      tone="warning"
      title={`Open a report about ${person.fullName}?`}
      description={`Blocked by ${plural(blockedBy, 'person', 'people')}. It joins the moderation queue.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={report.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={report.isPending} loadingLabel="Opening…">
            Open report
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Reason"
          options={REASON_CATEGORY_OPTIONS}
          value={reason}
          placeholder="Choose a reason"
          onChange={(value) => setReason(value as ReasonCategory)}
          error={reasonError}
          disabled={report.isPending}
        />
        <div className="flex flex-col gap-2">
          <span className="text-body-md font-medium text-fg">Severity</span>
          <p className="flex h-10 items-center rounded-md border border-line bg-subtle px-3 text-body-md text-fg-secondary">
            {reason ? SEVERITY_BADGES[SEVERITY_OF_REASON[reason]].label : 'Set by the reason'}
          </p>
        </div>
      </div>
      <TextAreaField
        label="Details (required)"
        value={details}
        maxLength={MODERATION_LIMITS.reason}
        onChange={(event) => setDetails(event.target.value)}
        helper="Recorded in the audit log. Who blocked them isn’t shared with them."
        error={detailsError}
        disabled={report.isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="error" title={problem} /> : null}
    </DialogFrame>
  );
}
