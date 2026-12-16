'use client';

import { Lock, MessageSquareText, ShieldAlert, Star } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { initialsOf } from '@/features/dashboard-overview/lib/present';
import { useModerationPermissions } from '@/features/moderation-management/lib/permissions';
import { cn } from '@/lib/utils';

import {
  POSITIVE_FEEDBACK_TAGS,
  type AdminSessionDetail,
  type SessionFeedback,
} from '../../api/contract';
import { FEEDBACK_TAG_LABELS, formatDateTime, plural, ratingLabel } from '../../lib/format';
import { PersonLink, SettingsCard } from '../bookings-ui';

const STARS = [1, 2, 3, 4, 5] as const;

/** Shown for completed sessions, and for any session that has feedback. */
export function hasFeedbackSection(
  session: Pick<AdminSessionDetail, 'status' | 'feedback'>,
): boolean {
  return session.status === 'completed' || session.feedback.length > 0;
}

/** What the people in the session said about it afterwards. Read only. */
export function FeedbackCard({ session, index }: { session: AdminSessionDetail; index: number }) {
  const { feedback } = session;
  return (
    <SettingsCard
      index={index}
      title="Feedback"
      subtitle={
        feedback.length === 0
          ? 'From the people who took part.'
          : `${plural(feedback.length, 'person', 'people')} rated this session.`
      }
    >
      <p className="flex items-start gap-1.5 text-caption text-fg-secondary">
        <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        Comments are private to StudiPod. The partner never sees them.
      </p>
      {feedback.length === 0 ? (
        <div className="flex min-h-[160px] items-center justify-center">
          <EmptyState
            icon={MessageSquareText}
            title="No feedback yet"
            description="People are asked to rate the session 15 minutes after it ends."
          />
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {feedback.map((item) => (
            <FeedbackItem key={item.id} item={item} />
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

function FeedbackItem({ item }: { item: SessionFeedback }) {
  const { canView: canViewModeration } = useModerationPermissions();
  const wasChanged = item.updatedAt !== item.createdAt;
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar initials={initialsOf(item.author.fullName)} photoUrl={item.author.avatarUrl} />
        <div className="flex min-w-0 flex-1 flex-col">
          <PersonLink
            id={item.author.id}
            fullName={item.author.fullName}
            className="text-body-sm"
          />
          <span className="truncate text-caption text-fg-secondary">
            {formatDateTime(item.createdAt)}
            {wasChanged ? `, changed ${formatDateTime(item.updatedAt)}` : ''}
          </span>
        </div>
        <Rating value={item.rating} />
      </div>

      {item.tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
          {item.tags.map((tag) => (
            <li key={tag}>
              <Badge tone={POSITIVE_FEEDBACK_TAGS.includes(tag) ? 'success' : 'warning'}>
                {FEEDBACK_TAG_LABELS[tag]}
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}

      {item.studyAgain !== null ? (
        <p className="text-body-sm text-fg-secondary">
          Would study again:{' '}
          <span className="font-medium text-fg">{item.studyAgain ? 'Yes' : 'No'}</span>
        </p>
      ) : null}

      {item.comment?.trim() ? (
        <div className="flex flex-col gap-1 rounded-lg bg-canvas px-3.5 py-3">
          <p className="text-caption font-medium text-fg-secondary">Comment</p>
          <p className="text-body-sm break-words whitespace-pre-wrap text-fg">{item.comment}</p>
        </div>
      ) : null}

      {item.reported ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="danger" showDot>
            Reported a problem
          </Badge>
          {canViewModeration ? (
            <Link
              href="/moderation"
              className="inline-flex items-center gap-1 text-caption font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              <ShieldAlert aria-hidden className="size-3.5" />
              Open Moderation
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Five stars with the rating as text ("4 of 5") for everyone, screen readers included. */
function Rating({ value }: { value: number }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span aria-hidden className="flex items-center gap-0.5">
        {STARS.map((star) => (
          <Star
            key={star}
            className={cn(
              'size-4',
              star <= value ? 'fill-icon-warning text-icon-warning' : 'fill-none text-fg-tertiary',
            )}
          />
        ))}
      </span>
      <span className="text-caption font-medium text-fg">{ratingLabel(value)}</span>
    </span>
  );
}
