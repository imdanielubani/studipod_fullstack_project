'use client';

import {
  CalendarCheck,
  KeyRound,
  LifeBuoy,
  MailCheck,
  SearchX,
  ShieldCheck,
  Smartphone,
  Trash2,
  Undo2,
  UserCheck,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import type { Route } from 'next';
import { useId } from 'react';

import {
  collapseItems,
  ShowMoreControls,
  useShownCount,
} from '@/components/shared/collapsible-list';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

import type { UserProfile } from '../../api/contract';
import { formatStamp, plural } from '../../lib/format';
import { formatExamDays, formatExamMonth, NO_VALUE, ticketStatus, topicLabel } from './present';
import { ProfileCard, ProfileTable, StateCard, TwoLine, enter } from './profile-ui';

type Exam = UserProfile['exams'][number];
type Ticket = UserProfile['support'][number];
type Activity = UserProfile['activity'][number];

const ACTIVITY_ICONS: Record<Activity['kind'], LucideIcon> = {
  'account-made': UserPlus,
  'email-confirmed': MailCheck,
  'profile-finished': UserCheck,
  'signed-in': KeyRound,
  'ticket-sent': LifeBuoy,
  'deactivation-requested': Trash2,
  'deactivation-cancelled': Undo2,
  'admin-action': ShieldCheck,
  security: Smartphone,
};

/** Rows the Exams tab shows before "Show all" (candidates can have up to 1,000 exams, opened 50 at a time). */
const EXAM_ROWS = 10;

export function ExamsTab({ exams }: { exams: UserProfile['exams'] }) {
  const tableId = useId();
  const { shown, showMore, showFewer } = useShownCount(EXAM_ROWS);
  const rows = collapseItems(exams, shown, EXAM_ROWS).visible;
  if (exams.length === 0) {
    return (
      <StateCard
        icon={SearchX}
        title="No exams yet"
        description="Exams show here after they choose one."
      />
    );
  }
  return (
    <ProfileTable<Exam>
      title="Exams"
      subtitle="What they’re preparing for, and past exams."
      id={tableId}
      rows={rows}
      rowKey={(exam) => exam.examId}
      columns={[
        {
          key: 'exam',
          header: 'Examination',
          width: 300,
          cell: (exam) => <TwoLine primary={exam.name} secondary={exam.organisation} />,
        },
        { key: 'month', header: 'Exam month', width: 170, cell: (e) => formatExamMonth(e.month) },
        {
          key: 'subjects',
          header: 'Subjects',
          width: 300,
          cell: (e) => (e.subjects.length > 0 ? e.subjects.join(', ') : NO_VALUE),
        },
        { key: 'days', header: 'Exam days', width: 180, cell: (e) => formatExamDays(e.days) },
        {
          key: 'status',
          header: 'Status',
          cell: (e) =>
            e.isCurrent ? (
              <Badge tone="success" showDot>
                Current
              </Badge>
            ) : (
              <Badge tone="neutral" showDot>
                Past
              </Badge>
            ),
        },
      ]}
      footer={
        <>
          <span>{`Showing ${rows.length} of ${plural(exams.length, 'exam')}`}</span>
          <ShowMoreControls
            total={exams.length}
            shown={shown}
            limit={EXAM_ROWS}
            onMore={() => showMore(exams.length)}
            onFewer={showFewer}
            controls={tableId}
          />
        </>
      }
    />
  );
}

export function ActivityTab({ activity }: { activity: UserProfile['activity'] }) {
  if (activity.length === 0) {
    return (
      <StateCard
        icon={SearchX}
        title="No activity yet"
        description="Sign-ins, sessions and bookings show here."
      />
    );
  }
  const motion = enter();
  return (
    <div className="flex flex-col gap-6">
      <div style={motion.style} className={motion.className}>
        <Alert tone="info" title="Private messages aren’t shown here">
          Activity lists what happened, never what was said or written.
        </Alert>
      </div>
      <ProfileCard title="Recent activity" index={1}>
        <ol className="flex flex-col gap-3.5">
          {activity.map((event, index) => {
            const Icon = ACTIVITY_ICONS[event.kind] ?? CalendarCheck;
            const row = enter(index + 1);
            return (
              <li
                key={event.id}
                style={row.style}
                className={`flex items-center gap-3 ${row.className}`}
              >
                <time
                  dateTime={event.at}
                  className="w-[110px] shrink-0 text-caption text-fg-secondary"
                >
                  {formatStamp(event.at)}
                </time>
                <span
                  aria-hidden
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-subtle text-icon-strong"
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="flex min-w-0 flex-col gap-px">
                  <p className="text-body-sm font-medium text-fg">{event.title}</p>
                  {event.detail ? (
                    <p className="text-caption text-fg-secondary">{event.detail}</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </ProfileCard>
    </div>
  );
}

export function SupportTab({ tickets }: { tickets: UserProfile['support'] }) {
  if (tickets.length === 0) {
    return (
      <StateCard icon={SearchX} title="No tickets" description="They haven’t contacted support." />
    );
  }
  return (
    <ProfileTable<Ticket>
      title="Support tickets"
      subtitle="Click a ticket to open it in Support."
      rows={tickets}
      rowKey={(ticket) => ticket.id}
      href={(ticket) => ({
        href: `/support/${encodeURIComponent(ticket.id)}` as Route,
        label: `Open ${ticket.reference} in Support`,
      })}
      columns={[
        {
          key: 'ticket',
          header: 'Ticket',
          width: 400,
          cell: (t) => <TwoLine primary={t.subject} secondary={t.reference} />,
        },
        { key: 'category', header: 'Category', width: 180, cell: (t) => topicLabel(t.topic) },
        {
          key: 'status',
          header: 'Status',
          width: 170,
          cell: (t) => {
            const status = ticketStatus(t.status);
            return (
              <Badge tone={status.tone} showDot>
                {status.label}
              </Badge>
            );
          },
        },
        { key: 'opened', header: 'Opened', cell: (t) => formatStamp(t.createdAt) },
      ]}
      footer={`Showing ${tickets.length} of ${plural(tickets.length, 'ticket')}`}
    />
  );
}
