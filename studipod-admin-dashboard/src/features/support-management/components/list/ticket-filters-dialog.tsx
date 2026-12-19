'use client';

import { Filter } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { SelectField } from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';

import {
  TICKET_PRIORITIES,
  TICKET_TOPICS,
  type SupportAgent,
  type TicketPriority,
  type TicketTopic,
} from '../../api/contract';
import { PRIORITY_LABELS, TOPIC_LABELS } from '../../lib/format';

export type TicketFilters = {
  priority: TicketPriority | null;
  topic: TicketTopic | null;
  /** "me", "unassigned" or an administrator id. */
  assignee: string | null;
  from: string | null;
  to: string | null;
};

export const NO_TICKET_FILTERS: TicketFilters = {
  priority: null,
  topic: null,
  assignee: null,
  from: null,
  to: null,
};

/** How many filters are set, for the button's count (a date range counts once). */
export function countFilters(filters: TicketFilters): number {
  const { from, to, ...rest } = filters;
  return Object.values(rest).filter((value) => value !== null).length + (from || to ? 1 : 0);
}

/** "Assigned to me", "Unassigned" or the agent's full name. */
export function assigneeLabel(value: string, agents: ReadonlyArray<SupportAgent>): string {
  if (value === 'me') return 'Assigned to me';
  if (value === 'unassigned') return 'Unassigned';
  return agents.find((agent) => agent.id === value)?.name ?? 'One agent';
}

/** Words for the filters that are on ("Urgent, Billing, Unassigned"). */
export function filterLabels(
  filters: TicketFilters,
  agents: ReadonlyArray<SupportAgent>,
): string[] {
  const range =
    filters.from || filters.to
      ? `Created ${filters.from ? `from ${filters.from}` : ''}${filters.from && filters.to ? ' ' : ''}${filters.to ? `to ${filters.to}` : ''}`
      : null;
  return [
    filters.priority ? PRIORITY_LABELS[filters.priority] : null,
    filters.topic ? TOPIC_LABELS[filters.topic] : null,
    filters.assignee ? assigneeLabel(filters.assignee, agents) : null,
    range,
  ].filter((label): label is string => label !== null);
}

const withAny = (any: string, options: ReadonlyArray<{ value: string; label: string }>) => [
  { value: '', label: any },
  ...options,
];

/** Filter tickets by priority, category, assignee and when they were created. */
export function TicketFiltersDialog({
  value,
  agents,
  onApply,
  onClose,
}: {
  value: TicketFilters;
  agents: ReadonlyArray<SupportAgent>;
  onApply: (filters: TicketFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<TicketFilters>(value);
  const set = <K extends keyof TicketFilters>(key: K, next: TicketFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: next }));
  const isBackwards = Boolean(draft.from && draft.to && draft.from > draft.to);

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Filter}
      tone="neutral"
      size="wide"
      title="Filter tickets"
      description="Filters apply to every status tab."
      onSubmit={() => {
        if (!isBackwards) onApply(draft);
      }}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={countFilters(draft) === 0}
            onClick={() => setDraft(NO_TICKET_FILTERS)}
          >
            Clear all
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isBackwards}>
            Show tickets
          </Button>
        </>
      }
      footerClassName="max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Priority"
          options={withAny(
            'Any priority',
            TICKET_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })),
          )}
          value={draft.priority ?? ''}
          onChange={(next) => set('priority', (next || null) as TicketPriority | null)}
        />
        <SelectField
          label="Category"
          options={withAny(
            'Any category',
            TICKET_TOPICS.map((t) => ({ value: t, label: TOPIC_LABELS[t] })),
          )}
          value={draft.topic ?? ''}
          onChange={(next) => set('topic', (next || null) as TicketTopic | null)}
        />
        <SelectField
          label="Assignee"
          className="sm:col-span-2"
          options={withAny('Anyone', [
            { value: 'me', label: 'Assigned to me' },
            { value: 'unassigned', label: 'Unassigned' },
            ...agents.filter((a) => !a.isYou).map((a) => ({ value: a.id, label: a.name })),
          ])}
          value={draft.assignee ?? ''}
          onChange={(next) => set('assignee', next || null)}
        />
        <TextField
          label="Created from"
          type="date"
          value={draft.from ?? ''}
          onChange={(event) => set('from', event.target.value || null)}
        />
        <TextField
          label="Created to"
          type="date"
          value={draft.to ?? ''}
          onChange={(event) => set('to', event.target.value || null)}
          error={isBackwards ? 'The end date must be on or after the start date.' : undefined}
          helper="Days in UTC."
        />
      </div>
    </DialogFrame>
  );
}
