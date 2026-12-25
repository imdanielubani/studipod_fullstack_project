'use client';

import {
  Check,
  Eye,
  FileText,
  Film,
  ImageIcon,
  MessageSquare,
  MessagesSquare,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { Button, TextButton, buttonVariants } from '@/components/ui/button';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { SettingsCard, enter } from '@/features/email-settings/components/email-ui';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { initialsOf } from '@/features/moderation-management/components/moderation-ui';
import { cn } from '@/lib/utils';

import { formatCount, plural, quoted, reportedByLabel } from '../../lib/format';
import { formatFeedWhen, formatFeedWhenInSentence } from '../../lib/time';
import { userHref } from '../feed-ui';
import { MediaGallery, MediaStrip, ReelPlayer } from './feed-media-view';
import { outcomeOf, type Evidence, type ReviewModel } from './review-model';

/** The author: name, who they are, and two numbers. */
export function AuthorCard({
  model,
  index = 0,
}: {
  model: Pick<ReviewModel, 'author'>;
  index?: number;
}) {
  const motion = enter(index);
  const { author } = model;
  const numbers = [
    {
      label: author.earlierReports === 1 ? 'Earlier report' : 'Earlier reports',
      value: author.earlierReports,
    },
    { label: 'Posts', value: author.posts },
  ];
  return (
    <section
      aria-label={`About ${author.fullName}`}
      style={motion.style}
      className={cn(
        'flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm sm:flex-row sm:items-center',
        motion.className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar size="lg" initials={initialsOf(author.fullName)} photoUrl={author.avatarUrl} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            href={userHref(author.id)}
            className="truncate rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {author.fullName}
          </Link>
          <p className="truncate text-caption text-fg-secondary">
            {author.profession} · {author.exam} · joined {author.joined}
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

const EVIDENCE_ICONS: Record<Evidence['kind'], LucideIcon> = {
  post: FileText,
  reel: Film,
  comment: MessageSquare,
  photo: ImageIcon,
};

function EvidenceRow({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-3 border-t border-line py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong"
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <p className="text-body-sm font-medium text-fg">{title}</p>
          {action}
        </div>
        {children}
      </div>
    </li>
  );
}

/** What was shared and what the people reporting it wrote. Nothing here can be changed. */
export function EvidenceCard({
  model,
  index = 0,
  onPreview,
}: {
  model: ReviewModel;
  index?: number;
  onPreview: () => void;
}) {
  const [showAllNotes, setShowAllNotes] = useState(false);
  const notes = model.report?.notes ?? [];
  const [first, ...rest] = notes;
  return (
    <SettingsCard
      index={index}
      title="Evidence"
      action={<span className="text-caption text-fg-secondary">Read only</span>}
    >
      <ul className="flex flex-col">
        <EvidenceRow
          icon={EVIDENCE_ICONS[model.evidence.kind]}
          title={model.evidence.label}
          action={
            <TextButton onClick={onPreview} className="text-body-sm">
              Open in feed
            </TextButton>
          }
        >
          <p className="text-body-sm text-fg-secondary">
            {model.evidence.kind === 'photo'
              ? `In the post ${quoted(model.evidence.text)}`
              : quoted(model.evidence.text)}
          </p>
          {model.evidence.detail ? (
            <p className="text-caption text-fg-secondary">{model.evidence.detail}</p>
          ) : null}
          <MediaStrip
            media={model.evidence.media}
            video={model.evidence.video}
            onOpen={onPreview}
          />
        </EvidenceRow>
        {first ? (
          <EvidenceRow icon={MessagesSquare} title="Notes from the people reporting">
            {showAllNotes ? (
              <ul className="flex flex-col gap-1 text-body-sm text-fg-secondary">
                {notes.map((note) => (
                  <li key={note}>{quoted(note)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-fg-secondary">
                {quoted(first)}
                {rest.length > 0 ? (
                  <>
                    {' '}
                    <TextButton onClick={() => setShowAllNotes(true)} className="text-body-sm">
                      and {formatCount(rest.length)} more
                    </TextButton>
                  </>
                ) : null}
              </p>
            )}
          </EvidenceRow>
        ) : null}
      </ul>
    </SettingsCard>
  );
}

/** Reason, where, how many reported it (never who) and who handled it. */
export function ReportCard({ model, index = 0 }: { model: ReviewModel; index?: number }) {
  const outcome = outcomeOf(model);
  if (model.reports === 0 || !model.report) {
    return (
      <SettingsCard index={index} title="Details">
        <Facts
          rows={[
            { label: 'Where', value: model.where },
            ...(model.sharedWith ? [{ label: 'Shared with', value: model.sharedWith }] : []),
            { label: 'Posted', value: formatFeedWhen(model.postedAt) },
            ...(model.commentsOff === null
              ? []
              : [{ label: 'Comments', value: model.commentsOff ? 'Turned off' : 'On' }]),
            { label: 'Reports', value: 'None' },
          ]}
        />
      </SettingsCard>
    );
  }
  return (
    <SettingsCard index={index} title="Report">
      <Facts
        rows={[
          { label: 'Reason', value: model.report.reason },
          { label: 'Where', value: model.where },
          { label: 'Reported by', value: reportedByLabel(model.reports) },
          { label: 'Handled by', value: outcome?.by ?? 'No one yet' },
        ]}
      />
    </SettingsCard>
  );
}

type Step = { title: string; detail: string; state: 'done' | 'current' | 'waiting' };

export function progressSteps(model: ReviewModel): Step[] {
  const outcome = outcomeOf(model);
  return [
    {
      title: 'Submitted',
      detail: model.report ? formatFeedWhen(model.report.firstAt) : 'Not reported',
      state: model.report ? 'done' : 'waiting',
    },
    outcome
      ? { title: 'Under review', detail: outcome.by, state: 'done' }
      : {
          title: 'Under review',
          detail: 'Not started',
          state: model.report ? 'current' : 'waiting',
        },
    outcome
      ? {
          title: 'Decision',
          detail: `${outcome.label}, ${formatFeedWhenInSentence(outcome.at)}`,
          state: 'done',
        }
      : { title: 'Decision', detail: 'Needs a reason', state: 'waiting' },
    outcome
      ? { title: 'Closed', detail: 'People who reported it were told', state: 'done' }
      : { title: 'Closed', detail: 'People who reported it are told', state: 'waiting' },
  ];
}

/** Submitted, under review, decision, closed. */
export function ProgressCard({ model, index = 0 }: { model: ReviewModel; index?: number }) {
  const steps = progressSteps(model);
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

/** The decision made, or what can be done. */
export function DecisionCard({
  model,
  index = 0,
  onDecide,
}: {
  model: ReviewModel;
  index?: number;
  onDecide: (() => void) | null;
}) {
  const outcome = outcomeOf(model);
  if (model.decision) {
    return (
      <SettingsCard index={index} title="Decision">
        <Facts
          rows={[
            { label: 'Decision', value: model.decision.label },
            { label: 'Reason', value: model.decision.reason },
            { label: 'Decided by', value: model.decision.by },
            { label: 'When', value: formatFeedWhen(model.decision.at) },
            {
              label: `${model.author.fullName} told`,
              value: model.decision.toldAuthor ? 'Yes' : 'No',
            },
          ]}
        />
      </SettingsCard>
    );
  }
  if (outcome && model.moderation) {
    return (
      <SettingsCard index={index} title="Decision">
        <Facts
          rows={[
            { label: 'Outcome', value: outcome.label },
            { label: 'Reason', value: model.moderation.reason },
            { label: 'By', value: model.moderation.by },
            { label: 'When', value: formatFeedWhen(model.moderation.at) },
          ]}
        />
      </SettingsCard>
    );
  }
  const isReported = model.status === 'reported';
  return (
    <SettingsCard
      index={index}
      title="Decision"
      subtitle={
        isReported
          ? `No decision yet. ${plural(model.reports, 'person', 'people')} reported this ${model.noun}.`
          : `Nothing to decide. No one is waiting for a decision on this ${model.noun}.`
      }
    >
      {isReported && onDecide ? (
        <div>
          <Button onClick={onDecide}>Decide</Button>
        </div>
      ) : isReported ? (
        <p className="text-body-sm text-fg-secondary">Deciding needs the feed.act permission.</p>
      ) : null}
    </SettingsCard>
  );
}

/** Feed reports are decided here; reports about the person go to Moderation. */
export function EscalationCard({ model, index = 0 }: { model: ReviewModel; index?: number }) {
  return (
    <SettingsCard index={index} title="Escalation" subtitle="Not escalated">
      <p className="text-body-sm text-fg-secondary">
        Feed reports are decided here by admins with the feed.act permission. Reports about{' '}
        {model.author.fullName} as a person, not this {model.noun}, go to the Moderation queue.
      </p>
      <div>
        <Link href="/moderation" className={buttonVariants({ variant: 'secondary' })}>
          Open the Moderation queue
        </Link>
      </div>
    </SettingsCard>
  );
}

/** Everything that happened to it, newest first. */
export function HistoryCard({
  model,
  index = 0,
}: {
  model: Pick<ReviewModel, 'history'>;
  index?: number;
}) {
  const entries = [...model.history].reverse();
  return (
    <SettingsCard index={index} title="History">
      <ol className="flex flex-col">
        {entries.map((entry, position) => (
          <li
            key={`${entry.at}-${position}`}
            className="flex gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0"
          >
            <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-line-strong" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p className="text-body-sm font-medium text-fg">{entry.title}</p>
                <p className="text-caption text-fg-secondary">{formatFeedWhen(entry.at)}</p>
              </div>
              <p className="text-caption text-fg-secondary">{entry.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </SettingsCard>
  );
}

/** How the item looks to candidates in the feed. Read only. */
export function FeedPreviewDialog({ model, onClose }: { model: ReviewModel; onClose: () => void }) {
  const { author, evidence } = model;
  const Icon = EVIDENCE_ICONS[evidence.kind];
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Eye}
      tone="brand"
      size="wide"
      title={`${model.number} in the feed`}
      description="How candidates see it. Read only."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <article className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <header className="flex items-center gap-3">
          <Avatar size="md" initials={initialsOf(author.fullName)} photoUrl={author.avatarUrl} />
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-body-sm font-medium text-fg">{author.fullName}</p>
            <p className="truncate text-caption text-fg-secondary">
              {author.exam} · {formatFeedWhen(model.postedAt)}
            </p>
          </div>
        </header>
        {evidence.kind === 'comment' ? (
          <p className="text-caption text-fg-secondary">{evidence.detail}</p>
        ) : null}
        <p className="text-body-md text-fg">
          {evidence.kind === 'photo' ? evidence.text.replace(/…$/, '') : evidence.text}
        </p>
        {evidence.video ? (
          <div className="flex justify-center">
            <ReelPlayer video={evidence.video} />
          </div>
        ) : evidence.media.length > 0 ? (
          <MediaGallery media={evidence.media} />
        ) : evidence.kind !== 'comment' && evidence.kind !== 'post' ? (
          <div className="grid aspect-video place-items-center rounded-lg bg-canvas text-icon">
            <div className="flex flex-col items-center gap-2">
              <Icon aria-hidden className="size-8" />
              <span className="text-caption text-fg-secondary">{evidence.label}</span>
            </div>
          </div>
        ) : null}
        {evidence.kind === 'post' || evidence.kind === 'photo' ? (
          <p className="text-caption text-fg-secondary">{evidence.detail}</p>
        ) : null}
        {model.commentsOff ? (
          <p className="text-caption text-fg-secondary">Comments are turned off.</p>
        ) : null}
      </article>
    </DialogFrame>
  );
}
