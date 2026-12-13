'use client';

import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  GROUPS_ERROR_CODES as CODES,
  GROUPS_LIMITS,
  type GroupDetail,
  type GroupFlag,
  type GroupReportReason,
} from '../../api/contract';
import { useResolveGroupReport } from '../../api/queries';
import { formatDateTime, plural } from '../../lib/format';
import { enter, PersonLink, SettingsCard } from '../groups-ui';

export const GROUP_REPORT_REASON_LABELS: Record<GroupReportReason, string> = {
  spam: 'Spam',
  harassment: 'Harassment',
  offensive: 'Offensive or rude',
  other: 'Something else',
};

/** "2 open" or "None open", for the card's subtitle. */
function openLine(reports: ReadonlyArray<GroupFlag>): string {
  const open = reports.filter((report) => report.status === 'open').length;
  return open === 0 ? 'None open' : `${open} open`;
}

/**
 * Reports candidates made about the group itself (its name, description or purpose), newest
 * first. With groups.manage an open report can be resolved with a note.
 */
export function GroupReportsCard({
  group,
  index,
  canManage,
}: {
  group: GroupDetail;
  index: number;
  canManage: boolean;
}) {
  const [resolving, setResolving] = useState<GroupFlag | null>(null);
  const reports = group.groupReports;

  return (
    <>
      <SettingsCard
        index={index}
        title="Group reports"
        subtitle={
          reports.length === 0
            ? 'About the group itself, like its name or description.'
            : `${openLine(reports)} · about the group itself.`
        }
      >
        {reports.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg bg-canvas px-3.5 py-3">
            <ShieldCheck aria-hidden className="size-4 shrink-0 text-icon" />
            <p className="text-body-sm text-fg-secondary">No one has reported this group.</p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {reports.map((report, position) => (
              <GroupReportRow
                key={report.id}
                report={report}
                position={position}
                onResolve={canManage ? () => setResolving(report) : null}
              />
            ))}
          </ul>
        )}
      </SettingsCard>
      {resolving ? (
        <ResolveReportDialog group={group} report={resolving} onClose={() => setResolving(null)} />
      ) : null}
    </>
  );
}

function GroupReportRow({
  report,
  position,
  onResolve,
}: {
  report: GroupFlag;
  position: number;
  onResolve: (() => void) | null;
}) {
  const motion = enter(Math.min(position, 8));
  const isOpen = report.status === 'open';
  return (
    <li
      style={motion.style}
      className={cn('flex flex-col gap-2 py-3 first:pt-0 last:pb-0', motion.className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <p className="text-body-sm font-semibold text-fg">
            {GROUP_REPORT_REASON_LABELS[report.reason]}
          </p>
          <Badge tone={isOpen ? 'warning' : 'success'} showDot>
            {isOpen ? 'Open' : 'Resolved'}
          </Badge>
        </div>
        {isOpen && onResolve ? (
          <Button
            variant="secondary"
            onClick={onResolve}
            aria-haspopup="dialog"
            aria-label={`Resolve the ${GROUP_REPORT_REASON_LABELS[report.reason].toLowerCase()} report from ${report.reporter.fullName}`}
            className="h-8 px-3"
          >
            <CheckCircle2 aria-hidden className="size-4" />
            Resolve
          </Button>
        ) : null}
      </div>
      {report.details ? (
        <p className="rounded-lg bg-canvas px-3.5 py-2.5 text-body-sm break-words whitespace-pre-line text-fg">
          “{report.details}”
        </p>
      ) : (
        <p className="text-caption text-fg-tertiary">No details given.</p>
      )}
      <div className="flex min-w-0 items-center gap-2 text-caption text-fg-secondary">
        <span className="min-w-0 truncate">
          Reported by{' '}
          <PersonLink
            id={report.reporter.id}
            fullName={report.reporter.fullName}
            className="text-caption"
          />
        </span>
        <span aria-hidden>·</span>
        <span className="shrink-0">{formatDateTime(report.createdAt)}</span>
      </div>
      {!isOpen ? (
        <p className="text-caption break-words text-fg-secondary">
          Resolved
          {report.resolvedBy ? ` by ${report.resolvedBy.fullName}` : ''}
          {report.resolvedAt ? ` on ${formatDateTime(report.resolvedAt)}` : ''}
          {report.resolutionNote ? `: ${report.resolutionNote}` : ''}
        </p>
      ) : null}
    </li>
  );
}

/** Resolving a report about the group: a required note (kept with the report), then done. */
export function ResolveReportDialog({
  group,
  report,
  onClose,
}: {
  group: GroupDetail;
  report: GroupFlag;
  onClose: () => void;
}) {
  const resolve = useResolveGroupReport();
  const [note, setNote] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isPending = resolve.isPending;
  const noteError = hasTried && !note.trim() ? 'Enter a note before you resolve it.' : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    const text = note.trim();
    if (!text) return;
    resolve.mutate(
      { groupId: group.id, reportId: report.id, note: text },
      {
        onSuccess: () => {
          notify.success({
            id: 'group-report-resolved',
            title: 'Report resolved',
            description: `${report.reporter.fullName}’s report about ${group.name} is closed.`,
          });
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && (error.status === 409 || error.code === CODES.alreadyResolved)) {
            return setProblem('Someone already resolved this report. Close this to see it.');
          }
          if (isApiError(error) && error.status === 404) {
            return setProblem('This report or group no longer exists.');
          }
          if (isApiError(error) && error.code === CODES.validation) {
            return setProblem('Check the note: it’s required and can be up to 500 characters.');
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
      description={`${GROUP_REPORT_REASON_LABELS[report.reason]}, reported by ${report.reporter.fullName} about ${group.name}.`}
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
        maxLength={GROUPS_LIMITS.resolutionNote}
        onChange={(event) => setNote(event.target.value)}
        helper={`What you did or found. Kept with the report. ${plural(GROUPS_LIMITS.resolutionNote, 'character')} at most.`}
        error={noteError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
