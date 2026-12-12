'use client';

import { CalendarRange } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';

import {
  MAX_CUSTOM_RANGE_DAYS,
  customRangeErrors,
  formatRange,
  todayUtc,
  type RangeErrors,
} from '../../lib/activity-range';

type CustomRangeFormProps = {
  /** The applied range, when there is one. */
  from: string;
  to: string;
  /** Problems the server reported for the applied range. */
  serverErrors?: RangeErrors;
  onApply: (range: { from: string; to: string }) => void;
};

const DAY_MS = 86_400_000;

/** The first day of this month, or 30 days back early in the month, for a fresh form. */
function suggestedStart(today: string): string {
  const monthStart = `${today.slice(0, 8)}01`;
  if (monthStart !== today) return monthStart;
  return new Date(Date.parse(`${today}T00:00:00Z`) - 29 * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Custom range for Activity: a start and end date (whole UTC days, both included), checked
 * here with the same rules as the backend before anything is loaded.
 */
export function CustomRangeForm({ from, to, serverErrors, onApply }: CustomRangeFormProps) {
  const today = todayUtc();
  const [draftFrom, setDraftFrom] = useState(from || suggestedStart(today));
  const [draftTo, setDraftTo] = useState(to || today);
  const [errors, setErrors] = useState<RangeErrors>({});
  const shown = { ...serverErrors, ...errors };
  const isApplied = draftFrom === from && draftTo === to && Boolean(from && to);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problems = customRangeErrors(draftFrom, draftTo);
    setErrors(problems);
    if (Object.keys(problems).length === 0) onApply({ from: draftFrom, to: draftTo });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label="Custom date range"
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-elevation-sm motion-safe:animate-in motion-safe:animation-duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 md:p-5"
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
        <TextField
          label="From"
          type="date"
          value={draftFrom}
          max={draftTo || today}
          onChange={(event) => {
            setDraftFrom(event.target.value);
            setErrors({});
          }}
          error={shown.from}
          required
        />
        <TextField
          label="To"
          type="date"
          value={draftTo}
          min={draftFrom || undefined}
          max={today}
          onChange={(event) => {
            setDraftTo(event.target.value);
            setErrors({});
          }}
          error={shown.to}
          required
        />
        <Button type="submit" disabled={isApplied} className="sm:mt-7">
          <CalendarRange aria-hidden className="size-4" />
          {isApplied ? 'Applied' : 'Apply'}
        </Button>
      </div>
      <p className="text-caption text-fg-secondary">
        {from && to ? `Showing ${formatRange(from, to)}. ` : ''}
        Whole days in UTC, both dates included, up to {MAX_CUSTOM_RANGE_DAYS} days. A single day is
        shown by hour.
      </p>
    </form>
  );
}
