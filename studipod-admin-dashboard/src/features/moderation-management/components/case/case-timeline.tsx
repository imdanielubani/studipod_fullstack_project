'use client';

import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  CornerUpLeft,
  Eye,
  EyeOff,
  Flag,
  Gavel,
  MessageSquareReply,
  Scale,
  ShieldAlert,
  UserPlus,
  UserRoundPlus,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { cn } from '@/lib/utils';

import type { CaseDetail, CaseTimelineKind } from '../../api/contract';
import {
  adminName,
  caseTitle,
  formatWhen,
  formatWhenInSentence,
  timelineTitle,
} from '../../lib/format';
import { SettingsCard } from '../moderation-ui';

const KIND_STYLE: Record<CaseTimelineKind, { icon: LucideIcon; tone: string }> = {
  submitted: { icon: Flag, tone: 'bg-brand-soft text-icon-brand' },
  reportAdded: { icon: UserRoundPlus, tone: 'bg-brand-soft text-icon-brand' },
  assigned: { icon: UserPlus, tone: 'bg-subtle text-icon-strong' },
  escalated: { icon: ArrowUpRight, tone: 'bg-danger-bg text-icon-danger' },
  sentBack: { icon: CornerUpLeft, tone: 'bg-subtle text-icon-strong' },
  accessOpened: { icon: Eye, tone: 'bg-warning-bg text-icon-warning' },
  accessEnded: { icon: EyeOff, tone: 'bg-subtle text-icon-strong' },
  decided: { icon: Gavel, tone: 'bg-success-bg text-icon-success' },
  closed: { icon: CheckCircle2, tone: 'bg-success-bg text-icon-success' },
  appealed: { icon: Scale, tone: 'bg-warning-bg text-icon-warning' },
  appealAnswered: { icon: MessageSquareReply, tone: 'bg-brand-soft text-icon-brand' },
  blockAdded: { icon: Ban, tone: 'bg-subtle text-icon-strong' },
  repeatedBlocks: { icon: ShieldAlert, tone: 'bg-danger-bg text-icon-danger' },
};

/** Second line under a timeline entry. */
function subtitleOf(entry: CaseDetail['timeline'][number], item: CaseDetail): string | null {
  switch (entry.kind) {
    case 'submitted':
      return caseTitle(item);
    case 'reportAdded':
      return 'Added to this report';
    case 'assigned':
      return entry.actor.fullName ? `Assigned to ${entry.actor.fullName}` : null;
    case 'accessOpened':
      return 'For 30 minutes, reported messages only';
    case 'blockAdded':
      return 'Who blocked them isn’t shown. They aren’t told.';
    default:
      return null;
  }
}

/** Everything that happened to the report, newest first. */
export function HistorySection({ item, index = 0 }: { item: CaseDetail; index?: number }) {
  const ordered = [...item.timeline].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <SettingsCard
      index={index}
      title="History"
      subtitle="Newest first. People who reported or blocked aren’t named."
    >
      <ol className="flex flex-col">
        {ordered.map((entry, position) => {
          const style = KIND_STYLE[entry.kind];
          const Icon = style.icon;
          const isLast = position === ordered.length - 1;
          const subtitle = subtitleOf(entry, item);
          return (
            <li key={`${entry.kind}:${entry.at}:${position}`} className="flex gap-3">
              <p className="w-[92px] shrink-0 pt-1.5 text-caption text-fg-secondary max-sm:hidden">
                {formatWhen(entry.at)}
              </p>
              <div className="flex flex-col items-center">
                <span
                  className={cn('grid size-8 shrink-0 place-items-center rounded-full', style.tone)}
                >
                  <Icon aria-hidden className="size-4" />
                </span>
                {!isLast ? <span aria-hidden className="w-px flex-1 bg-line" /> : null}
              </div>
              <div className={cn('flex min-w-0 flex-1 flex-col gap-0.5', !isLast && 'pb-5')}>
                <p className="pt-1.5 text-body-sm font-medium text-fg">{timelineTitle(entry)}</p>
                <p className="text-caption text-fg-secondary sm:hidden">{formatWhen(entry.at)}</p>
                {subtitle ? <p className="text-caption text-fg-secondary">{subtitle}</p> : null}
                {entry.note ? (
                  <p className="mt-1 rounded-lg bg-canvas px-3 py-2 text-body-sm break-words whitespace-pre-line text-fg">
                    {entry.note}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </SettingsCard>
  );
}

/** Not escalated, waiting for a Super Admin, or sent back with advice. */
export function EscalationSection({
  item,
  index = 0,
  canEscalate,
  onEscalate,
}: {
  item: CaseDetail;
  index?: number;
  canEscalate: boolean;
  onEscalate: () => void;
}) {
  const escalation = item.escalation;
  if (!escalation || (escalation.sentBack && item.status !== 'escalated')) {
    return (
      <div className="flex flex-col gap-5">
        {escalation?.sentBack ? (
          <SettingsCard index={index} title="Sent back with advice">
            <Facts
              rows={[
                { label: 'Escalated by', value: adminName(escalation.by) },
                { label: 'Sent back by', value: adminName(escalation.sentBack.by) },
                { label: 'When', value: formatWhen(escalation.sentBack.at) },
              ]}
            />
            <p className="rounded-lg bg-canvas px-3.5 py-3 text-body-sm break-words whitespace-pre-line text-fg">
              “{escalation.sentBack.advice}”
            </p>
          </SettingsCard>
        ) : null}
        <SettingsCard
          index={index + 1}
          title="Not escalated"
          subtitle="Escalate when you’re not sure, or it’s too serious to decide alone. A Super Admin decides, or sends it back with advice."
          action={
            canEscalate ? (
              <Button variant="secondary" onClick={onEscalate}>
                <ArrowUpRight aria-hidden className="size-4" />
                Escalate
              </Button>
            ) : undefined
          }
        >
          <span className="sr-only">No escalation yet.</span>
        </SettingsCard>
      </div>
    );
  }
  return (
    <SettingsCard
      index={index}
      title={item.status === 'escalated' ? 'Waiting for a Super Admin' : 'Escalated'}
      subtitle={
        item.status === 'escalated'
          ? undefined
          : `Decided after it was escalated ${formatWhenInSentence(escalation.at)}.`
      }
    >
      <Facts
        rows={[
          { label: 'Escalated by', value: adminName(escalation.by) },
          { label: 'When', value: formatWhen(escalation.at) },
        ]}
      />
      <div className="flex flex-col gap-1 rounded-lg bg-canvas px-3.5 py-3">
        <p className="text-caption font-medium text-fg-secondary">Reason</p>
        <p className="text-body-sm break-words whitespace-pre-line text-fg">{escalation.reason}</p>
      </div>
    </SettingsCard>
  );
}
