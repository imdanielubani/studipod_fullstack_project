'use client';

import { Check } from 'lucide-react';

import { Avatar } from '@/components/ui/avatar';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { cn } from '@/lib/utils';

import type { CaseDetail } from '../../api/contract';
import {
  blockedByLabel,
  countLabel,
  decisionLabel,
  formatCount,
  formatTime,
  formatWhen,
  formatWhenInSentence,
  handlerLabel,
  reasonLabel,
  reportedByLabel,
} from '../../lib/format';
import { PersonLink, SettingsCard, enter, initialsOf } from '../moderation-ui';

/** The person reported: name, id, email and three numbers. */
export function PersonCard({ item, index = 0 }: { item: CaseDetail; index?: number }) {
  const motion = enter(index);
  const stats = item.subjectStats;
  const numbers = [
    { label: countLabel(stats.earlierReports, 'Earlier report'), value: stats.earlierReports },
    { label: 'Sessions', value: stats.sessions },
    { label: 'Blocked by', value: stats.blockedBy },
  ];
  return (
    <section
      aria-label={`About ${item.subject.fullName}`}
      style={motion.style}
      className={cn(
        'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm sm:flex-row sm:items-center',
        motion.className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar
          size="lg"
          initials={initialsOf(item.subject.fullName)}
          photoUrl={item.subject.avatarUrl}
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <PersonLink person={item.subject} className="text-body-md text-link" />
          <p className="truncate text-caption text-fg-secondary">
            {item.subject.shortId} · {item.subject.email}
          </p>
        </div>
      </div>
      <dl className="flex shrink-0 gap-6">
        {numbers.map((number) => (
          <div key={number.label} className="flex flex-col items-start gap-0.5 sm:items-end">
            <dd className="text-body-md font-semibold text-fg tabular-nums">
              {formatCount(number.value)}
            </dd>
            <dt className="order-last text-caption text-fg-secondary">{number.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Reason, where, how many reported or blocked them (never who) and who handles it. */
export function ReportCard({ item, index = 0 }: { item: CaseDetail; index?: number }) {
  return (
    <SettingsCard index={index} title="Report">
      <Facts
        rows={[
          { label: 'Reason', value: reasonLabel(item.reason) },
          {
            label: 'Where',
            value: item.where === 'privateMessages' ? 'Private messages' : 'Profile',
          },
          ...(item.reportsCount > 0 || item.blocksCount === 0
            ? [{ label: 'Reported by', value: reportedByLabel(item) }]
            : []),
          ...(item.blocksCount > 0
            ? [{ label: 'Blocked by', value: blockedByLabel(item.blockersCount) }]
            : []),
          { label: 'Handled by', value: handlerLabel(item) },
        ]}
      />
    </SettingsCard>
  );
}

type Step = { title: string; detail: string; state: 'done' | 'current' | 'waiting' };

function lastOf(item: CaseDetail, kind: CaseDetail['timeline'][number]['kind']) {
  return [...item.timeline].reverse().find((entry) => entry.kind === kind) ?? null;
}

export function progressSteps(item: CaseDetail): Step[] {
  const assigned = lastOf(item, 'assigned');
  const closed = lastOf(item, 'closed');
  const isClosed = item.status === 'closed';
  const hasDecision = item.decision !== null;

  const review: Step =
    item.status === 'submitted'
      ? { title: 'Under review', detail: 'Not started', state: 'waiting' }
      : item.status === 'escalated'
        ? {
            title: 'Escalated',
            detail: `To Super Admins, ${formatWhenInSentence(item.escalation?.at ?? item.createdAt)}`,
            state: 'current',
          }
        : {
            title: 'Under review',
            detail: item.assignee
              ? `${item.assignee.fullName}${assigned ? `, since ${formatTime(assigned.at)}` : ''}`
              : 'Started',
            state: hasDecision ? 'done' : 'current',
          };

  return [
    {
      title: 'Submitted',
      detail: formatWhen(item.createdAt),
      state: item.status === 'submitted' ? 'current' : 'done',
    },
    review,
    item.decision
      ? {
          title: 'Decision',
          detail: `${decisionLabel(item.decision)}, ${formatWhenInSentence(item.decision.createdAt)}`,
          state: 'done',
        }
      : { title: 'Decision', detail: 'Needs a reason', state: 'waiting' },
    isClosed
      ? {
          title: 'Closed',
          detail: closed ? formatWhen(closed.at) : 'People who reported it were told',
          state: 'done',
        }
      : {
          title: 'Closed',
          detail: hasDecision ? 'Ready to close' : 'People who reported it are told',
          state: hasDecision ? 'current' : 'waiting',
        },
  ];
}

/** Submitted, under review (or escalated), decision, closed. */
export function ProgressCard({ item, index = 0 }: { item: CaseDetail; index?: number }) {
  const steps = progressSteps(item);
  return (
    <SettingsCard index={index} title="Progress">
      <ol className="flex flex-col gap-4">
        {steps.map((step, position) => (
          <li
            key={step.title}
            className="flex items-start gap-3"
            aria-current={step.state === 'current' ? 'step' : undefined}
          >
            <span
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full text-caption font-semibold transition-colors duration-200',
                step.state === 'done' && 'bg-success-bg text-icon-success',
                step.state === 'current' && 'bg-action text-on-brand',
                step.state === 'waiting' && 'bg-subtle text-fg-secondary',
              )}
            >
              {step.state === 'done' ? <Check aria-hidden className="size-3.5" /> : position + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-body-sm font-medium text-fg">{step.title}</p>
              <p className="text-caption text-fg-secondary">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </SettingsCard>
  );
}
