'use client';

import {
  Ban,
  Flag,
  History,
  MessageSquare,
  Quote as QuoteIcon,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { TextButton } from '@/components/ui/button';
import { hasPermission } from '@/config/navigation';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

import type { CaseDetail } from '../../api/contract';
import {
  REPEATED_BLOCKS_LABEL,
  REPEATED_BLOCKS_TEXT,
  blockDetail,
  blockTitle,
  blockedSomeone,
  formatDay,
  formatWhenInSentence,
  plural,
  REPORT_SOURCE_LABELS,
  reasonLabel,
} from '../../lib/format';
import { useModerationPermissions } from '../../lib/permissions';
import { SettingsCard, caseHref, groupHref, userHref } from '../moderation-ui';
import {
  AskAccessFlow,
  NoMessagesPermissionDialog,
  OpenMessages,
  TimeUpDialog,
  messagesLabel,
} from './private-messages';

const OUTCOME_LABELS: Record<string, string> = {
  dismissed: 'dismissed',
  warn: 'warning sent',
  restrict: 'messaging restricted',
  suspend: 'suspended',
  block: 'blocked',
};

function EvidenceRow({
  icon: Icon,
  title,
  detail,
  action,
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  detail?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-3 border-t border-line py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0 text-icon-strong" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-body-sm font-medium text-fg">{title}</p>
            {detail ? <p className="text-caption text-fg-secondary">{detail}</p> : null}
          </div>
          {action}
        </div>
        {children}
      </div>
    </li>
  );
}

type ReportGroup = { id: string; name: string };

/** The study groups the reports came from, each once with how many reports. */
function groupsOf(item: CaseDetail): Array<{ group: ReportGroup; count: number }> {
  const found = new Map<string, { group: ReportGroup; count: number }>();
  for (const report of item.reports) {
    if (!report.group) continue;
    const seen = found.get(report.group.id);
    found.set(report.group.id, { group: report.group, count: (seen?.count ?? 0) + 1 });
  }
  return [...found.values()];
}

/** "From study group <name>": a link to the group with groups.view, plain text otherwise. */
export function StudyGroupSource({
  group,
  canViewGroups,
}: {
  group: ReportGroup;
  canViewGroups: boolean;
}) {
  return (
    <>
      From study group{' '}
      {canViewGroups ? (
        <Link
          href={groupHref(group.id)}
          className="rounded-sm text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {group.name}
        </Link>
      ) : (
        <span>{group.name}</span>
      )}
    </>
  );
}

const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** One evidence row per study group the reports came from. */
function StudyGroupRows({ item }: { item: CaseDetail }) {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  const canViewGroups = hasPermission(permissions, 'groups.view');
  return groupsOf(item).map(({ group, count }) => (
    <EvidenceRow
      key={group.id}
      icon={UsersRound}
      title={<StudyGroupSource group={group} canViewGroups={canViewGroups} />}
      detail={`${plural(count, 'report')} from its group chat`}
    />
  ));
}

/** "20 to 22 Nov" or "22 Nov". */
function spanOf(from: string, to: string): string {
  const start = formatDay(from);
  const end = formatDay(to);
  if (start === end) return start;
  const [startDay, ...startRest] = start.split(' ');
  const [, ...endRest] = end.split(' ');
  return startRest.join(' ') === endRest.join(' ') ? `${startDay} to ${end}` : `${start} to ${end}`;
}

/** The last time someone ended access, if it was after the last opening. */
function lastAccess(item: CaseDetail) {
  const entries = [...item.timeline].reverse();
  const ended = entries.find((entry) => entry.kind === 'accessEnded');
  const opened = entries.find((entry) => entry.kind === 'accessOpened');
  if (!ended || !opened || Date.parse(ended.at) < Date.parse(opened.at)) return null;
  return { opened, ended };
}

/**
 * What the report is based on, read only: the reported messages (content hidden
 * until access is granted), notes from the people who reported it, earlier
 * reports and account activity.
 */
export function EvidenceSection({ item, index = 0 }: { item: CaseDetail; index?: number }) {
  const { canReadMessages } = useModerationPermissions();
  const [dialog, setDialog] = useState<'ask' | 'denied' | 'timeUp' | null>(null);
  const handleTimeUp = useCallback(() => setDialog('timeUp'), []);
  const messages = item.evidence.messages;
  const isOpen = item.access !== null;
  const previous = lastAccess(item);
  const notes = item.reports.filter((report) => report.details);
  const stats = item.subjectStats;
  const canAsk = item.status !== 'closed';

  const ask = () => setDialog(canReadMessages && item.can.readMessages ? 'ask' : 'denied');

  return (
    <>
      {item.repeatedBlocks ? (
        <Alert tone="warning" title={REPEATED_BLOCKS_LABEL}>
          {REPEATED_BLOCKS_TEXT} Who blocked them isn’t shown, and they aren’t told.
        </Alert>
      ) : null}
      {messages && isOpen ? (
        <OpenMessages item={item} index={index} onTimeUp={handleTimeUp} />
      ) : null}
      <SettingsCard
        index={index + 1}
        title="Evidence"
        action={<span className="text-caption text-fg-secondary">Read only</span>}
      >
        <ul className="flex flex-col">
          {messages ? (
            <EvidenceRow
              icon={MessageSquare}
              title={messagesLabel(messages.count)}
              detail={
                isOpen
                  ? 'Open now. Shown above.'
                  : previous
                    ? `Opened by ${previous.opened.actor.fullName ?? 'an admin'} ${formatWhenInSentence(previous.opened.at)} · hidden again`
                    : `${messages.conversations === 1 ? 'One private conversation' : plural(messages.conversations, 'private conversation')}, ${spanOf(messages.from, messages.to)} · content hidden`
              }
              action={
                !isOpen && canAsk ? (
                  <TextButton onClick={ask}>{previous ? 'Ask again' : 'Ask for access'}</TextButton>
                ) : undefined
              }
            />
          ) : null}
          <StudyGroupRows item={item} />
          {item.blocks.map((block) => (
            <EvidenceRow
              key={block.id}
              icon={Ban}
              title={blockTitle(block)}
              detail={blockDetail(block)}
            />
          ))}
          {item.kind === 'user' ? (
            <EvidenceRow
              icon={UserRound}
              title="Profile"
              detail="Name, photo and details as candidates see them"
              action={
                <Link
                  href={userHref(item.subject.id)}
                  className="text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                >
                  Open profile
                </Link>
              }
            />
          ) : null}
          {notes.map((report) => (
            <EvidenceRow
              key={report.id}
              icon={QuoteIcon}
              title={
                report.source === 'admin' ? 'Note from an admin' : 'Note from the person reporting'
              }
              detail={[
                reasonLabel(report.reason),
                report.source === 'admin'
                  ? null
                  : report.group
                    ? `from study group ${report.group.name}`
                    : `from ${REPORT_SOURCE_LABELS[report.source]}`,
                formatWhenInSentence(report.createdAt),
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <p className="rounded-lg bg-canvas px-3.5 py-2.5 text-body-sm break-words whitespace-pre-line text-fg">
                “{report.details}”
              </p>
            </EvidenceRow>
          ))}
          {item.evidence.earlierCases.map((earlier) => (
            <EvidenceRow
              key={earlier.id}
              icon={Flag}
              title={
                <>
                  Earlier report,{' '}
                  <Link
                    href={caseHref(earlier.id)}
                    className="text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    {earlier.number}
                  </Link>
                </>
              }
              detail={[
                reasonLabel(earlier.reason),
                earlier.outcome
                  ? `${OUTCOME_LABELS[earlier.outcome] ?? earlier.outcome}${earlier.closedAt ? ` on ${formatDay(earlier.closedAt)}` : ''}${earlier.closedBy ? ` by ${earlier.closedBy.fullName}` : ''}`
                  : 'still open',
              ].join(' · ')}
            />
          ))}
          <EvidenceRow
            icon={History}
            title="Account activity"
            detail={[
              stats.lastActiveAt
                ? `Last active ${formatWhenInSentence(stats.lastActiveAt)}`
                : 'Not active yet',
              plural(stats.sessionsThisWeek, 'session') + ' this week',
              blockedSomeone(stats.hasBlocked),
            ].join(' · ')}
          />
        </ul>
      </SettingsCard>
      {messages && !isOpen && canAsk ? (
        <Alert tone="info" title="Message content is hidden">
          Ask for 30-minute access with a reason. It’s recorded, and Super Admins are told.
        </Alert>
      ) : null}

      {dialog === 'ask' ? <AskAccessFlow item={item} onClose={() => setDialog(null)} /> : null}
      {dialog === 'denied' ? <NoMessagesPermissionDialog onClose={() => setDialog(null)} /> : null}
      {dialog === 'timeUp' ? (
        <TimeUpDialog onClose={() => setDialog(null)} onAskAgain={ask} />
      ) : null}
    </>
  );
}
