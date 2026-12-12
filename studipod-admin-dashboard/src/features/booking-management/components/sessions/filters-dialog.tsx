'use client';

import { Filter } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { SelectField } from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { useUserFilterOptions } from '@/features/user-management/api/queries';

import {
  NO_SESSION_FILTERS,
  SESSION_KINDS,
  VISIBILITIES,
  type SessionFilters,
  type SessionKind,
  type SessionStatus,
  type SessionTab,
  type Visibility,
} from '../../api/contract';
import { useBookingSettings } from '../../api/queries';
import {
  KIND_LABELS,
  STATUS_LABELS,
  TAB_LABELS,
  VISIBILITY_LABELS,
  formatMinutes,
} from '../../lib/format';

/** Statuses a session can have on each tab (the status filter only offers these). */
export const TAB_STATUSES: Record<SessionTab, ReadonlyArray<SessionStatus>> = {
  upcoming: ['confirmed'],
  requests: ['proposed', 'confirmed'],
  inProgress: ['confirmed'],
  history: ['completed', 'cancelled', 'declined', 'expired', 'noShow'],
};

const withAny = (any: string, options: ReadonlyArray<{ value: string; label: string }>) => [
  { value: '', label: any },
  ...options,
];

/** How many filters are set, for the button's count. */
export function countFilters(filters: SessionFilters): number {
  const { from, to, ...rest } = filters;
  return Object.values(rest).filter((value) => value !== null).length + (from || to ? 1 : 0);
}

/**
 * Filter sessions: status, visibility, type, exam, subject, length and dates. Clear all
 * stays inactive until something is chosen; dates must run forwards.
 */
export function SessionFiltersDialog({
  tab,
  value,
  onApply,
  onClose,
}: {
  tab: SessionTab;
  value: SessionFilters;
  onApply: (filters: SessionFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<SessionFilters>(value);
  const options = useUserFilterOptions();
  const settings = useBookingSettings();
  const set = <K extends keyof SessionFilters>(key: K, next: SessionFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: next }));
  const hasFilters = countFilters(draft) > 0;
  const isBackwards = Boolean(draft.from && draft.to && draft.from > draft.to);
  const statuses = TAB_STATUSES[tab];
  const lengths = [
    ...new Set([
      ...(settings.data?.settings.sessionLengths ?? []),
      ...(draft.minutes ? [draft.minutes] : []),
    ]),
  ].sort((a, b) => a - b);

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Filter}
      tone="neutral"
      size="wide"
      title="Filter sessions"
      description={`Filters apply to ${TAB_LABELS[tab].label}.`}
      onSubmit={() => {
        if (!isBackwards) onApply({ ...draft, subject: draft.subject?.trim() || null });
      }}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={!hasFilters}
            onClick={() => setDraft(NO_SESSION_FILTERS)}
          >
            Clear all
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isBackwards}>
            Show sessions
          </Button>
        </>
      }
      footerClassName="max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Status"
          options={withAny(
            'Any status',
            statuses.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
          )}
          value={draft.status ?? ''}
          onChange={(next) => set('status', (next || null) as SessionStatus | null)}
          disabled={statuses.length < 2}
        />
        <SelectField
          label="Visibility"
          options={withAny(
            'Any visibility',
            VISIBILITIES.map((item) => ({ value: item, label: VISIBILITY_LABELS[item] })),
          )}
          value={draft.visibility ?? ''}
          onChange={(next) => set('visibility', (next || null) as Visibility | null)}
        />
        <SelectField
          label="Type"
          options={withAny(
            'Any type',
            SESSION_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
          )}
          value={draft.kind ?? ''}
          onChange={(next) => set('kind', (next || null) as SessionKind | null)}
        />
        <SelectField
          label="Exam"
          options={withAny('Any exam', options.data?.exams ?? [])}
          value={draft.examId ?? ''}
          onChange={(next) => set('examId', next || null)}
          disabled={options.isPending && !draft.examId}
        />
        <TextField
          label="Subject"
          placeholder="e.g. Pharmacology"
          value={draft.subject ?? ''}
          onChange={(event) => set('subject', event.target.value || null)}
        />
        <SelectField
          label="Length"
          options={withAny(
            'Any length',
            lengths.map((minutes) => ({ value: String(minutes), label: formatMinutes(minutes) })),
          )}
          value={draft.minutes ? String(draft.minutes) : ''}
          onChange={(next) => set('minutes', next ? Number(next) : null)}
        />
        <TextField
          label="From"
          type="date"
          value={draft.from ?? ''}
          onChange={(event) => set('from', event.target.value || null)}
        />
        <TextField
          label="To"
          type="date"
          value={draft.to ?? ''}
          onChange={(event) => set('to', event.target.value || null)}
          error={isBackwards ? 'The end date must be on or after the start date.' : undefined}
          helper="Days in UTC, by when the session starts."
        />
      </div>
    </DialogFrame>
  );
}
