'use client';

import { CalendarRange, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';

export type FilterChip = { key: string; label: string; onRemove: () => void };

/** The filters that are on, each removable, and Clear filters. */
export function ActiveFilters({
  chips,
  onClearAll,
}: {
  chips: ReadonlyArray<FilterChip>;
  onClearAll: () => void;
}) {
  if (chips.length === 0) return null;
  return (
    <div className="flex animate-in flex-wrap items-center gap-2 px-5 pb-4 ease-ui-out animation-duration-150 slide-in-from-top-1">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-line bg-brand-soft pr-1 pl-3 text-caption font-medium text-link"
        >
          <span className="truncate">{chip.label}</span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Remove filter: ${chip.label}`}
            className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-surface focus-visible:shadow-focus focus-visible:outline-none"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </span>
      ))}
      <Button variant="ghost" className="h-7 px-2 text-caption" onClick={onClearAll}>
        Clear filters
      </Button>
    </div>
  );
}

/** Toolbar button that opens the date range. */
export function DatesButton({ isOn, onClick }: { isOn: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-body-md font-medium whitespace-nowrap text-fg',
        'hover:bg-action-secondary-hover focus-visible:shadow-focus focus-visible:outline-none',
        isOn && 'border-action text-link',
      )}
    >
      <CalendarRange aria-hidden className="size-4" />
      Dates
    </button>
  );
}

/** From and to days (UTC, inclusive). The end can't come before the start. */
export function DatesDialog({
  from,
  to,
  onApply,
  onClose,
}: {
  from: string | null;
  to: string | null;
  onApply: (range: { from: string | null; to: string | null }) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({ from: from ?? '', to: to ?? '' });
  const isBackwards = Boolean(draft.from && draft.to && draft.from > draft.to);
  const hasDates = Boolean(draft.from || draft.to);
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={CalendarRange}
      tone="neutral"
      title="Choose dates"
      description="Days are in UTC and include both ends."
      onSubmit={() => {
        if (!isBackwards) onApply({ from: draft.from || null, to: draft.to || null });
      }}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={!hasDates}
            onClick={() => setDraft({ from: '', to: '' })}
          >
            Clear dates
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isBackwards}>
            Show events
          </Button>
        </>
      }
      footerClassName="max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="From"
          type="date"
          value={draft.from}
          onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))}
        />
        <TextField
          label="To"
          type="date"
          value={draft.to}
          onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))}
          error={isBackwards ? 'The end date must be on or after the start date.' : undefined}
        />
      </div>
    </DialogFrame>
  );
}

/** Phones: "Page 2 of 4" with Previous and Next. */
export function PhonePager({
  page,
  pageCount,
  onChange,
  summary,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  summary: string;
}) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3 md:hidden">
      <p className="text-caption text-fg-secondary">{summary}</p>
      {pageCount > 1 ? (
        <nav aria-label="Pages on phones" className="flex items-center justify-between gap-2">
          <Button
            variant="secondary"
            className="h-9 px-3"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
          >
            <ChevronLeft aria-hidden className="size-4" />
            Previous
          </Button>
          <span className="text-caption font-medium text-fg">{`Page ${page} of ${pageCount}`}</span>
          <Button
            variant="secondary"
            className="h-9 px-3"
            disabled={page >= pageCount}
            onClick={() => onChange(page + 1)}
          >
            Next
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
