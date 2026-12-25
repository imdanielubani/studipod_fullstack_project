'use client';

import {
  Crown,
  Flag,
  Lock,
  PauseCircle,
  Pencil,
  PlayCircle,
  Trash2,
  UserMinus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  RowMenu,
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  caseHref,
  CaseStatusBadge,
  SeverityBadge,
} from '@/features/moderation-management/components/moderation-ui';
import { reasonLabel } from '@/features/moderation-management/lib/format';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { cn } from '@/lib/utils';

import type { GroupDetail, GroupEventKind, GroupMember } from '../../api/contract';
import {
  NOT_SET,
  VISIBILITY_DETAILS,
  formatDateTime,
  formatDay,
  formatMembers,
  historyText,
  plural,
} from '../../lib/format';
import { enter, PersonLink, RoleBadge, SettingsCard } from '../groups-ui';

/** Description, exam, who can join, status and dates. Never message contents. */
export function OverviewCard({ group, index }: { group: GroupDetail; index: number }) {
  return (
    <SettingsCard index={index} title="Overview" subtitle="As members see it in the webapp.">
      {group.description ? (
        <p className="rounded-lg bg-canvas px-3.5 py-2.5 text-body-sm break-words whitespace-pre-line text-fg">
          {group.description}
        </p>
      ) : (
        <p className="text-body-sm text-fg-tertiary">No description.</p>
      )}
      <Facts
        rows={[
          { label: 'Exam', value: group.exam?.name ?? NOT_SET },
          { label: 'Who can join', value: VISIBILITY_DETAILS[group.visibility] },
          { label: 'Members', value: formatMembers(group) },
          {
            label: 'Pending invitations',
            value:
              group.pendingInvitationsCount === 0 ? 'None' : String(group.pendingInvitationsCount),
          },
          { label: 'Created', value: formatDateTime(group.createdAt) },
          { label: 'Last changed', value: formatDateTime(group.updatedAt) },
          ...(group.suspension
            ? [{ label: 'Suspended', value: formatDateTime(group.suspension.at) }]
            : []),
          ...(group.deletedAt
            ? [{ label: 'Deleted', value: formatDateTime(group.deletedAt) }]
            : []),
        ]}
      />
      <p className="flex items-center gap-1.5 text-caption text-fg-secondary">
        <Lock aria-hidden className="size-3.5 shrink-0" />
        Messages in the group chat stay private and aren’t shown here.
      </p>
    </SettingsCard>
  );
}

/** Everyone in the group with their role and when they joined; the owner first. */
export function MembersCard({
  group,
  index,
  canChange,
  onRemove,
  onMakeOwner,
  onChangeOwner,
}: {
  group: GroupDetail;
  index: number;
  /** groups.manage and the group isn't deleted. */
  canChange: boolean;
  onRemove: (member: GroupMember) => void;
  onMakeOwner: (member: GroupMember) => void;
  onChangeOwner: () => void;
}) {
  const hasOthers = group.members.some((m) => m.role !== 'owner');
  const actionsFor = (member: GroupMember): RowAction[] =>
    member.role === 'owner'
      ? []
      : [
          {
            key: 'owner',
            label: 'Make group admin',
            icon: Crown,
            onSelect: () => onMakeOwner(member),
          },
          {
            key: 'remove',
            label: 'Remove from group',
            icon: UserMinus,
            tone: 'danger',
            onSelect: () => onRemove(member),
          },
        ];

  return (
    <SettingsCard
      index={index}
      title="Members"
      subtitle={`${plural(group.memberCount, 'member')}, up to ${group.memberLimit}. The group admin can’t be removed; change the group admin first.`}
      action={
        canChange && hasOthers ? (
          <Button variant="secondary" onClick={onChangeOwner} aria-haspopup="dialog">
            <Crown aria-hidden className="size-4" />
            Change group admin
          </Button>
        ) : undefined
      }
    >
      {group.members.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">No one is in this group.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {group.members.map((member, position) => {
            const motion = enter(Math.min(position, 8));
            return (
              <li
                key={member.id}
                style={motion.style}
                className={cn(
                  'flex items-center gap-3 py-3 first:pt-0 last:pb-0',
                  motion.className,
                )}
              >
                <Avatar initials={member.initials} photoUrl={member.photoUrl} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <PersonLink id={member.id} fullName={member.fullName} className="text-body-sm" />
                  <span className="text-caption text-fg-secondary">
                    {member.reference}
                    <span className="max-sm:hidden"> · </span>
                    <span className="max-sm:block">joined {formatDay(member.joinedAt)}</span>
                  </span>
                </div>
                <RoleBadge role={member.role} />
                {canChange ? (
                  <div className="flex w-8 shrink-0 justify-end">
                    <RowMenu itemName={member.fullName} actions={actionsFor(member)} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </SettingsCard>
  );
}

/** Moderation cases about messages in the group chat; each opens in Moderation. */
export function ReportsCard({ group, index }: { group: GroupDetail; index: number }) {
  const open = group.reports.filter((report) => report.status !== 'closed').length;
  return (
    <SettingsCard
      index={index}
      title="Chat reports"
      subtitle={
        group.reports.length === 0
          ? 'About messages in the group chat.'
          : `${open === 0 ? 'None open' : `${open} open`} · about messages in the group chat.`
      }
    >
      {group.reports.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg bg-canvas px-3.5 py-3">
          <Flag aria-hidden className="size-4 shrink-0 text-icon" />
          <p className="text-body-sm text-fg-secondary">No one has reported messages here.</p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {group.reports.map((report) => (
            <li key={report.caseId} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={caseHref(report.caseId)}
                  className="rounded-sm text-body-sm font-semibold text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                >
                  {report.number}
                </Link>
                <CaseStatusBadge status={report.status} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-caption text-fg-secondary">
                <span>{reasonLabel(report.reason)}</span>
                <span aria-hidden>·</span>
                <span>{formatDay(report.createdAt)}</span>
                <SeverityBadge severity={report.severity} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

const KIND_STYLE: Record<GroupEventKind, { icon: LucideIcon; tone: string }> = {
  created: { icon: UsersRound, tone: 'bg-brand-soft text-icon-brand' },
  updated: { icon: Pencil, tone: 'bg-subtle text-icon-strong' },
  suspended: { icon: PauseCircle, tone: 'bg-warning-bg text-icon-warning' },
  restored: { icon: PlayCircle, tone: 'bg-success-bg text-icon-success' },
  deleted: { icon: Trash2, tone: 'bg-danger-bg text-icon-danger' },
  ownershipTransferred: { icon: Crown, tone: 'bg-brand-soft text-icon-brand' },
  memberRemoved: { icon: UserMinus, tone: 'bg-danger-bg text-icon-danger' },
};

/** What happened to the group, newest first, by candidates and by StudiPod. */
export function HistoryCard({ group, index }: { group: GroupDetail; index: number }) {
  const entries = group.history;
  return (
    <SettingsCard index={index} title="History" subtitle="Newest first.">
      {entries.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">Nothing has happened yet.</p>
      ) : (
        <ol className="flex flex-col">
          {entries.map((entry, position) => {
            const style = KIND_STYLE[entry.kind];
            const Icon = style.icon;
            const isLast = position === entries.length - 1;
            return (
              <li key={entry.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full',
                      style.tone,
                    )}
                  >
                    <Icon aria-hidden className="size-4" />
                  </span>
                  {!isLast ? <span aria-hidden className="w-px flex-1 bg-line" /> : null}
                </div>
                <div className={cn('flex min-w-0 flex-1 flex-col gap-1', !isLast && 'pb-5')}>
                  <p className="pt-1.5 text-body-sm font-medium text-fg">
                    {historyText(entry)}
                    {entry.administrator ? (
                      <Badge tone="brand" className="ml-2 align-middle">
                        Admin
                      </Badge>
                    ) : null}
                  </p>
                  <p className="text-caption text-fg-secondary">{formatDateTime(entry.at)}</p>
                  {entry.reason ? (
                    <p className="mt-1 rounded-lg bg-canvas px-3 py-2 text-body-sm break-words whitespace-pre-line text-fg">
                      {entry.reason}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SettingsCard>
  );
}
