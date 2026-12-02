'use client';

import { Download } from 'lucide-react';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import {
  IMPORT_LISTS,
  LIST_INFO,
  countOf,
  type ExportFilter,
  type ImportListKey,
} from '../../lib/import-lists';
import { SelectField } from '../shared/controls';
import { CardHeader, ImportCardShell } from './layout';

const STATUS_OPTIONS: ReadonlyArray<{ value: ExportFilter['status']; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live only' },
  { value: 'hidden', label: 'Hidden only' },
];

export type ExportSummary = { total: number; live: number; hidden: number } | null;

/** Export to CSV: list, country or group, status, then download. */
export function ExportCard({
  filter,
  onFilterChange,
  scopeOptions,
  summary,
  onDownload,
}: {
  filter: ExportFilter;
  onFilterChange: (filter: ExportFilter) => void;
  /** Countries (exams) or groups (professions); null when the list has no such choice. */
  scopeOptions: {
    label: string;
    all: string;
    options: Array<{ value: string; label: string }>;
  } | null;
  /** Counts for the current choice; null while the list loads. */
  summary: ExportSummary;
  onDownload: () => void;
}) {
  const statusLabelId = useId();
  const words =
    filter.list === 'languages' ? { on: 'shown', off: 'hidden' } : { on: 'live', off: 'hidden' };

  const summaryText =
    summary === null
      ? `Counting ${LIST_INFO[filter.list].many}…`
      : summary.total === 0
        ? 'Nothing matches these choices, so there’s nothing to export.'
        : filter.status === 'all'
          ? `${countOf(filter.list, summary.total)} will be exported (${summary.live.toLocaleString('en-GB')} ${words.on}, ${summary.hidden.toLocaleString('en-GB')} ${words.off}).`
          : `${countOf(filter.list, summary.total)} will be exported.`;

  return (
    <ImportCardShell>
      <CardHeader
        icon={Download}
        title="Export to CSV"
        description="Download a list as a spreadsheet, for example to check it or share it with your team."
      />
      <SelectField
        label="List"
        value={filter.list}
        onChange={(value) =>
          onFilterChange({ list: value as ImportListKey, scope: 'all', status: 'all' })
        }
        options={IMPORT_LISTS.map((key) => ({ value: key, label: LIST_INFO[key].label }))}
      />
      {scopeOptions ? (
        <SelectField
          label={scopeOptions.label}
          value={filter.scope}
          onChange={(scope) => onFilterChange({ ...filter, scope })}
          options={[{ value: 'all', label: scopeOptions.all }, ...scopeOptions.options]}
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <p id={statusLabelId} className="text-body-md font-medium text-fg">
          Status
        </p>
        <div
          role="radiogroup"
          aria-labelledby={statusLabelId}
          className="flex gap-1 rounded-[10px] bg-subtle p-1"
        >
          {STATUS_OPTIONS.map((option) => {
            const isChosen = option.value === filter.status;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isChosen}
                onClick={() => onFilterChange({ ...filter, status: option.value })}
                className={cn(
                  'h-8 min-w-fit flex-1 rounded-md px-3 text-left text-body-md font-medium whitespace-nowrap transition-colors duration-150 ease-ui-out',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                  isChosen
                    ? 'bg-surface text-fg shadow-elevation-xs'
                    : 'text-fg-secondary hover:text-fg',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-4 sm:gap-5 sm:pt-[21px]">
        <p className="text-caption text-fg-secondary" aria-live="polite">
          {summaryText}
        </p>
        <Button onClick={onDownload} disabled={!summary || summary.total === 0} className="w-full">
          Download CSV
        </Button>
      </div>
    </ImportCardShell>
  );
}
