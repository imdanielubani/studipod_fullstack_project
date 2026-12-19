'use client';

import { UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { SelectField } from '@/features/examination-management/components/shared/controls';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { isApiError } from '@/services/http/api-error';

import {
  SUPPORT_ERROR_CODES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_TOPICS,
  type SupportAgent,
  type TicketChanges,
  type TicketDetail,
  type TicketPriority,
  type TicketStatus,
  type TicketTopic,
} from '../../api/contract';
import { useSupportAgents, useTicketAction } from '../../api/queries';
import { PRIORITY_LABELS, PRIORITY_TARGETS, STATUS_LABELS, TOPIC_LABELS } from '../../lib/format';
import { PersonLine, PriorityBadge, SettingsCard, TicketStatusBadge } from '../support-ui';

/** Toast after a change, or the reason it failed. */
function useChange(ticket: TicketDetail) {
  const action = useTicketAction();
  const run = (
    request: Parameters<typeof action.mutate>[0],
    toast: { title: string; description: string },
  ) =>
    action.mutate(request, {
      onSuccess: () => notify.success({ id: `ticket-${request.kind}`, ...toast }),
      onError: (error) => {
        if (isApiError(error) && error.code === SUPPORT_ERROR_CODES.invalidAssignee) {
          notify.warning({
            id: 'ticket-assign-invalid',
            title: 'They can’t take tickets',
            description: 'Only active support agents can be assigned. Choose someone else.',
          });
          return;
        }
        notifyRequestFailure(error);
      },
    });
  return {
    isPending: action.isPending,
    assign: (agent: Pick<SupportAgent, 'id' | 'name'> | null) =>
      run(
        { kind: 'assign', ticketId: ticket.id, administratorId: agent?.id ?? null },
        agent
          ? {
              title: `Assigned to ${agent.name}`,
              description: `${ticket.reference} is theirs now.`,
            }
          : { title: 'Unassigned', description: `${ticket.reference} has no assignee now.` },
      ),
    update: (changes: TicketChanges, title: string) =>
      run(
        { kind: 'update', ticketId: ticket.id, changes },
        { title, description: 'Recorded in the ticket’s history.' },
      ),
  };
}

function AssigneeControls({ ticket }: { ticket: TicketDetail }) {
  const agents = useSupportAgents();
  const change = useChange(ticket);
  const items = agents.data?.items ?? [];
  const me = items.find((agent) => agent.isYou) ?? null;
  const current = ticket.assignee?.id ?? '';
  const options = items.map((agent) => ({
    value: agent.id,
    label: agent.isYou ? `${agent.name} (you)` : agent.name,
  }));
  // Keep the current assignee choosable even if they no longer appear in the list.
  if (ticket.assignee && !items.some((agent) => agent.id === ticket.assignee?.id)) {
    options.unshift({ value: ticket.assignee.id, label: ticket.assignee.name });
  }

  return (
    <div className="flex flex-col gap-3">
      <SelectField
        label="Assignee"
        options={options}
        placeholder={agents.isPending ? 'Loading agents…' : 'Unassigned'}
        value={current}
        disabled={change.isPending || agents.isPending}
        onChange={(id) => {
          const agent = items.find((item) => item.id === id);
          if (agent && agent.id !== current) change.assign(agent);
        }}
      />
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        {me && me.id !== current ? (
          <Button variant="secondary" onClick={() => change.assign(me)} disabled={change.isPending}>
            <UserPlus aria-hidden className="size-4" />
            Assign to me
          </Button>
        ) : null}
        {ticket.assignee ? (
          <Button variant="ghost" onClick={() => change.assign(null)} disabled={change.isPending}>
            <UserMinus aria-hidden className="size-4" />
            Unassign
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function PropertyControls({
  ticket,
  onClose,
}: {
  ticket: TicketDetail;
  /** Closing asks first. */
  onClose: () => void;
}) {
  const change = useChange(ticket);
  return (
    <div className="flex flex-col gap-3">
      <SelectField
        label="Status"
        options={TICKET_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
        value={ticket.status}
        disabled={change.isPending}
        onChange={(next) => {
          const status = next as TicketStatus;
          if (status === ticket.status) return;
          if (status === 'closed') return onClose();
          change.update({ status }, `Status changed to ${STATUS_LABELS[status]}`);
        }}
      />
      <SelectField
        label="Priority"
        options={TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
        value={ticket.priority}
        helper={`${PRIORITY_LABELS[ticket.priority]}: ${PRIORITY_TARGETS[ticket.priority]}.`}
        disabled={change.isPending}
        onChange={(next) => {
          const priority = next as TicketPriority;
          if (priority !== ticket.priority) {
            change.update({ priority }, `Priority changed to ${PRIORITY_LABELS[priority]}`);
          }
        }}
      />
      <SelectField
        label="Category"
        options={TICKET_TOPICS.map((t) => ({ value: t, label: TOPIC_LABELS[t] }))}
        value={ticket.topic}
        disabled={change.isPending}
        onChange={(next) => {
          const topic = next as TicketTopic;
          if (topic !== ticket.topic) {
            change.update({ topic }, `Category changed to ${TOPIC_LABELS[topic]}`);
          }
        }}
      />
    </div>
  );
}

/**
 * Who has the ticket and its status, priority and category. Assigning needs tickets.assign;
 * the rest needs tickets.reply. Without them the values are shown read only.
 */
export function TicketManageCard({
  ticket,
  index,
  canAssign,
  canReply,
  onClose,
}: {
  ticket: TicketDetail;
  index: number;
  canAssign: boolean;
  canReply: boolean;
  onClose: () => void;
}) {
  const readOnly = [
    ...(canAssign ? [] : [{ label: 'Assignee', value: <PersonLine person={ticket.assignee} /> }]),
    ...(canReply
      ? []
      : [
          { label: 'Status', value: <TicketStatusBadge status={ticket.status} /> },
          { label: 'Priority', value: <PriorityBadge priority={ticket.priority} /> },
          { label: 'Category', value: TOPIC_LABELS[ticket.topic] },
        ]),
  ];
  return (
    <SettingsCard index={index} title="Ticket" subtitle="Changes are saved straight away.">
      {canAssign ? <AssigneeControls ticket={ticket} /> : null}
      {canReply ? <PropertyControls ticket={ticket} onClose={onClose} /> : null}
      {readOnly.length > 0 ? <Facts rows={readOnly} /> : null}
    </SettingsCard>
  );
}

/** Closes the ticket once the confirmation is accepted. */
export function useCloseTicket(ticket: TicketDetail | undefined) {
  const action = useTicketAction();
  const [isAsking, setIsAsking] = useState(false);
  return {
    isAsking,
    isPending: action.isPending,
    ask: () => setIsAsking(true),
    cancel: () => setIsAsking(false),
    confirm: () => {
      if (!ticket) return;
      action.mutate(
        { kind: 'update', ticketId: ticket.id, changes: { status: 'closed' } },
        {
          onSuccess: () => {
            setIsAsking(false);
            notify.success({
              id: 'ticket-closed',
              title: `${ticket.reference} is closed`,
              description: 'The candidate can reopen it by replying within 7 days.',
            });
          },
          onError: (error) => notifyRequestFailure(error),
        },
      );
    },
  };
}
