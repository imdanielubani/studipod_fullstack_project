'use client';

import { Clock, Paperclip } from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import {
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';

import type { TicketRow } from '../../api/contract';
import { TOPIC_LABELS, formatAgo, formatDuration } from '../../lib/format';
import {
  PersonAvatar,
  PersonLine,
  PriorityBadge,
  TEXT_LINK,
  TicketStatusBadge,
  ticketHref,
} from '../support-ui';

/** How long the candidate has waited for support (open tickets), overdue in red. */
export function WaitingTime({ ticket, now }: { ticket: TicketRow; now: Date }) {
  if (ticket.status !== 'open' || !ticket.waitingSince) {
    return (
      <span className="whitespace-nowrap text-fg-secondary">
        Active {formatAgo(ticket.lastActivityAt, now)}
      </span>
    );
  }
  const waited = formatDuration(ticket.waitingSince, now);
  if (ticket.overdue) {
    return (
      <Badge tone="danger" showDot>
        Overdue · {waited}
      </Badge>
    );
  }
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-fg">
      <Clock aria-hidden className="size-3.5 shrink-0 text-icon" />
      {waited}
    </span>
  );
}

function TicketCell({ ticket }: { ticket: TicketRow }) {
  return (
    <TwoLine
      primary={
        <Link href={ticketHref(ticket.id)} className={TEXT_LINK}>
          {ticket.subject}
        </Link>
      }
      secondary={
        <span className="flex items-center gap-1.5">
          {ticket.reference}
          {ticket.replyCount > 0 ? <span>· {ticket.replyCount} replies</span> : null}
          {ticket.hasAttachments ? (
            <Paperclip aria-label="Has a screenshot" className="size-3 shrink-0" />
          ) : null}
        </span>
      }
    />
  );
}

function CandidateCell({ ticket }: { ticket: TicketRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <PersonAvatar name={ticket.candidate.name} photoUrl={ticket.candidate.photoUrl} />
      <TwoLine primary={ticket.candidate.name} secondary={ticket.candidate.email} />
    </div>
  );
}

/** The ticket list columns; `now` keeps waiting times current. */
export function ticketColumns(now: Date): ReadonlyArray<Column<TicketRow>> {
  return [
    {
      key: 'ticket',
      header: 'Ticket',
      width: 250,
      cell: (t) => <TicketCell ticket={t} />,
    },
    {
      key: 'candidate',
      header: 'Candidate',
      width: 210,
      cell: (t) => <CandidateCell ticket={t} />,
      cardCell: (t) => <PersonLine person={t.candidate} />,
    },
    {
      key: 'category',
      header: 'Category',
      width: 110,
      cell: (t) => <span className="block truncate">{TOPIC_LABELS[t.topic]}</span>,
      hideOnPhone: true,
    },
    {
      key: 'priority',
      header: 'Priority',
      width: 90,
      cell: (t) => <PriorityBadge priority={t.priority} />,
    },
    {
      key: 'assignee',
      header: 'Assignee',
      width: 160,
      cell: (t) => <PersonLine person={t.assignee} />,
      hideOnPhone: true,
    },
    {
      key: 'status',
      header: 'Status',
      width: 150,
      cell: (t) => <TicketStatusBadge status={t.status} />,
    },
    {
      key: 'waiting',
      header: 'Waiting',
      cell: (t) => <WaitingTime ticket={t} now={now} />,
    },
  ];
}
