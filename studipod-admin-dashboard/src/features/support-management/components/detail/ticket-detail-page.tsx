'use client';

import { SearchX, XCircle } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/features/examination-management/components/shared/dialogs';
import { isApiError } from '@/services/http/api-error';

import { SUPPORT_ERROR_CODES, type TicketDetail } from '../../api/contract';
import { useTicket } from '../../api/queries';
import { PRIORITY_LABELS, TOPIC_LABELS, formatDuration } from '../../lib/format';
import { useSupportPermissions } from '../../lib/permissions';
import { useNow } from '../../lib/use-now';
import {
  LoadErrorState,
  NoSupportAccess,
  STATE_BOX,
  SUPPORT_CRUMB,
  TICKETS_CRUMB,
  TicketStatusBadge,
} from '../support-ui';
import { TicketComposer } from './ticket-composer';
import { TicketManageCard, useCloseTicket } from './ticket-manage-card';
import { CandidateCard, DetailsCard, HistoryCard } from './ticket-side-cards';
import { TicketThread } from './ticket-thread';

const BACK = { href: TICKETS_CRUMB.href, label: 'Tickets' };
/** No border on the brand header; the phone copy in the page keeps it. */
const HEADER_BUTTON = 'lg:border-transparent';

const isNotFound = (error: unknown) =>
  isApiError(error) && (error.status === 404 || error.code === SUPPORT_ERROR_CODES.notFound);

/** "TCK-1042 · Grace Wanjiru · Billing". */
const headerLine = (ticket: TicketDetail) =>
  `${ticket.reference} · ${ticket.candidate.name} · ${TOPIC_LABELS[ticket.topic]}`;

/**
 * Support › one ticket: the conversation with the candidate and internal notes, a reply box
 * (tickets.reply), the assignee (tickets.assign), status, priority and category, the
 * candidate, key details and the history.
 */
export function TicketDetailPage({ id }: { id: string }) {
  const { canView, canReply, canAssign } = useSupportPermissions();
  const query = useTicket(id, canView);
  const ticket = query.data;
  const now = useNow();
  const close = useCloseTicket(ticket);
  const title = ticket?.subject ?? 'Ticket';
  const canClose = canReply && ticket !== undefined && ticket.status !== 'closed';
  const actions = canClose ? (
    <Button variant="secondary" className={HEADER_BUTTON} onClick={close.ask}>
      <XCircle aria-hidden className="size-4" />
      Close ticket
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title={title}
        badge={
          ticket ? (
            <TicketStatusBadge status={ticket.status} className="max-md:hidden" />
          ) : undefined
        }
        description={
          ticket
            ? headerLine(ticket)
            : query.isPending && canView
              ? 'Loading the ticket…'
              : undefined
        }
        breadcrumb={[SUPPORT_CRUMB, { label: ticket?.reference ?? 'Ticket' }]}
        back={BACK}
        stats={
          ticket
            ? [
                { label: 'Priority', value: PRIORITY_LABELS[ticket.priority] },
                {
                  label: ticket.status === 'open' ? 'Waiting' : 'Replies',
                  value:
                    ticket.status === 'open' && ticket.waitingSince
                      ? formatDuration(ticket.waitingSince, now)
                      : String(ticket.replyCount),
                },
                { label: 'Assignee', value: ticket.assignee?.name ?? 'Unassigned' },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={actions}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoSupportAccess />
        ) : query.isPending ? (
          <DetailSkeleton />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this ticket"
                description="The link may be wrong, or the ticket was removed."
                actions={
                  <Link href="/support" className={buttonVariants({ variant: 'secondary' })}>
                    Back to tickets
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this ticket"
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          )
        ) : (
          <TicketBody
            ticket={query.data}
            canReply={canReply}
            canAssign={canAssign}
            phoneActions={actions}
            onClose={close.ask}
          />
        )}
      </PageContent>

      {ticket ? (
        <ConfirmDialog
          open={close.isAsking}
          onClose={close.cancel}
          onConfirm={close.confirm}
          isPending={close.isPending}
          icon={XCircle}
          tone="warning"
          title={`Close ${ticket.reference}?`}
          description="Close it when nothing more is needed. The candidate isn’t sent a message."
          effects={[
            'It moves to the Closed tab',
            `${ticket.candidate.name} can reopen it by replying within 7 days`,
            'After 7 days they need to send a new ticket',
          ]}
          confirmLabel="Close ticket"
          pendingLabel="Closing…"
        />
      ) : null}
    </>
  );
}

function TicketBody({
  ticket,
  canReply,
  canAssign,
  phoneActions,
  onClose,
}: {
  ticket: TicketDetail;
  canReply: boolean;
  canAssign: boolean;
  phoneActions: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      {phoneActions ? (
        <div className="flex flex-wrap gap-2 lg:hidden [&>*]:flex-1">{phoneActions}</div>
      ) : null}
      {ticket.overdue ? (
        <Alert tone="error" title="This ticket is overdue">
          It’s past the first-reply target for {PRIORITY_LABELS[ticket.priority].toLowerCase()}{' '}
          priority. Reply as soon as you can.
        </Alert>
      ) : null}
      {!canReply ? (
        <Alert tone="info" title="You can view this ticket">
          Replying, internal notes and changing the status, priority or category need the
          tickets.reply permission.
        </Alert>
      ) : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <TicketThread ticket={ticket} index={0} />
          {canReply ? <TicketComposer ticket={ticket} index={1} /> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <TicketManageCard
            ticket={ticket}
            index={1}
            canAssign={canAssign}
            canReply={canReply}
            onClose={onClose}
          />
          <CandidateCard ticket={ticket} index={2} />
          <DetailsCard ticket={ticket} index={3} />
          <HistoryCard ticket={ticket} index={4} />
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the ticket…
      </p>
      {[0, 1].map((column) => (
        <div key={column} className="flex flex-col gap-5">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
            >
              <Skeleton className="h-5 w-40" />
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-4 w-full" />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
