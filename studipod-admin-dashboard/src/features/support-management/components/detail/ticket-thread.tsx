'use client';

import { Lock } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import type { ThreadEntry, TicketDetail } from '../../api/contract';
import { formatDateTime } from '../../lib/format';
import { PersonAvatar, SettingsCard, enter } from '../support-ui';
import { TicketScreenshot } from './ticket-screenshot';

/** Amber stripes that set internal notes apart from replies. */
const NOTE_STRIPES =
  'bg-[image:repeating-linear-gradient(135deg,rgb(253_230_138/0.45)_0_8px,transparent_8px_16px)]';

const BUBBLES: Record<ThreadEntry['kind'], string> = {
  candidate: 'rounded-tl-sm border border-line bg-canvas',
  agent: 'rounded-tr-sm border border-transparent bg-brand-soft',
  note: cn('rounded-tr-sm border border-dashed border-warning bg-warning-bg', NOTE_STRIPES),
};

function Entry({
  ticketId,
  entry,
  index,
}: {
  ticketId: string;
  entry: ThreadEntry;
  index: number;
}) {
  const isCandidate = entry.kind === 'candidate';
  const isNote = entry.kind === 'note';
  const motion = enter(Math.min(index, 8));
  return (
    <li
      style={motion.style}
      className={cn('flex gap-3', !isCandidate && 'flex-row-reverse', motion.className)}
      aria-label={
        isNote ? `Internal note from ${entry.author.name}` : `Message from ${entry.author.name}`
      }
    >
      <PersonAvatar name={entry.author.name} photoUrl={entry.author.photoUrl} />
      <div
        className={cn(
          'flex max-w-[min(560px,85%)] min-w-0 flex-col gap-1.5',
          !isCandidate && 'items-end',
        )}
      >
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-fg-secondary">
          <span className="font-semibold text-fg">{entry.author.name}</span>
          {isCandidate ? null : isNote ? (
            <Badge tone="warning">Internal note</Badge>
          ) : (
            <Badge tone="brand">Support</Badge>
          )}
          <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
        </p>
        <div className={cn('flex flex-col gap-2 rounded-2xl px-4 py-3', BUBBLES[entry.kind])}>
          {isNote ? (
            <p className="flex items-center gap-1.5 text-caption font-medium text-warning-fg">
              <Lock aria-hidden className="size-3.5 shrink-0" />
              Internal note, only the team sees this
            </p>
          ) : null}
          <p className="text-body-sm break-words whitespace-pre-line text-fg">{entry.body}</p>
          {entry.hasScreenshot ? (
            <TicketScreenshot
              ticketId={ticketId}
              messageId={entry.id}
              authorName={entry.author.name}
            />
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** The conversation, oldest first: the candidate on the left, the team on the right. */
export function TicketThread({ ticket, index }: { ticket: TicketDetail; index: number }) {
  return (
    <SettingsCard
      index={index}
      title="Conversation"
      subtitle="Replies go to the candidate by email and in the app. Internal notes never do."
    >
      <ol className="flex flex-col gap-5">
        {ticket.thread.map((entry, position) => (
          <Entry key={entry.id} ticketId={ticket.id} entry={entry} index={position} />
        ))}
      </ol>
    </SettingsCard>
  );
}
