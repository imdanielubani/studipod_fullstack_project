'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { PastSession } from '../../lib/sample-sessions';
import { useSessionsStore } from '../../lib/sessions-store';
import { DisputeDialog } from './dispute-dialog';
import {
  filterHistory,
  HISTORY_FILTERS,
  historyCounts,
  pageCount,
  pageOf,
  type HistoryFilter,
} from './history-filter';
import { HistoryCards, HistoryTable } from './history-rows';

/**
 * History (design "Sessions, history"): outcome chips with counts, a search over subjects and
 * partners, then the sessions 8 at a time. A table on tablet and desktop, a card list on
 * phones. Changing the filter or the search goes back to the first page. A no-show marked
 * against you can be disputed from its row.
 */
export function HistoryView() {
  const t = useTranslations('Sessions.history');
  const history = useSessionsStore((state) => state.history);
  const disputeNoShow = useSessionsStore((state) => state.disputeNoShow);
  const [disputing, setDisputing] = useState<PastSession | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const counts = historyCounts(history);
  const matching = filterHistory(history, filter, query);
  const pages = pageCount(matching.length);
  const currentPage = Math.min(page, pages);
  const rows = pageOf(matching, currentPage);
  const animationKey = `${filter}-${query.trim()}-${currentPage}`;

  const chooseFilter = (next: HistoryFilter) => {
    setFilter(next);
    setPage(1);
  };
  const clear = () => {
    setFilter('all');
    setQuery('');
    setPage(1);
  };
  const confirmDispute = (session: PastSession, message: string) => {
    setDisputing(null);
    disputeNoShow(session.id, message || undefined);
    notify.success({
      id: `dispute-${session.id}`,
      title: t('dispute.sentTitle'),
      description: t('dispute.sentBody'),
      dismissLabel: t('dispute.dismiss'),
    });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-5">
      <div className="flex animate-enter flex-col gap-3 lg:flex-row lg:items-center">
        <FilterChips filter={filter} counts={counts} onChange={chooseFilter} />
        <SearchBox
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
        />
      </div>

      {history.length === 0 ? (
        <HistoryMessage title={t('emptyTitle')} body={t('emptyBody')} />
      ) : rows.length === 0 ? (
        <HistoryMessage
          title={t('noResultsTitle')}
          body={t('noResultsBody')}
          action={
            <Button variant="secondary" size="md" onClick={clear} className="max-md:h-11">
              {t('clear')}
            </Button>
          }
        />
      ) : (
        <>
          <HistoryTable
            rows={rows}
            caption={t('caption')}
            animationKey={animationKey}
            onDispute={setDisputing}
          />
          <HistoryCards
            rows={rows}
            label={t('caption')}
            animationKey={animationKey}
            onDispute={setDisputing}
          />
          <Pagination
            shown={rows.length}
            total={matching.length}
            page={currentPage}
            pages={pages}
            onChange={setPage}
          />
        </>
      )}
      <DisputeDialog
        session={disputing}
        onCancel={() => setDisputing(null)}
        onConfirm={confirmDispute}
      />
    </div>
  );
}

function FilterChips({
  filter,
  counts,
  onChange,
}: {
  filter: HistoryFilter;
  counts: Record<HistoryFilter, number>;
  onChange: (filter: HistoryFilter) => void;
}) {
  const t = useTranslations('Sessions.history');
  return (
    // Phones: the chips scroll sideways, edge to edge, like the design.
    <div
      role="group"
      aria-label={t('filtersLabel')}
      className="-mx-4 scrollbar-none flex min-w-0 gap-2 overflow-x-auto px-4 py-0.5 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 lg:flex-1"
    >
      {HISTORY_FILTERS.map((entry) => {
        const isOn = entry === filter;
        return (
          <button
            key={entry}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(entry)}
            className={cn(
              'inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-4 text-body-md font-medium whitespace-nowrap md:h-9 md:rounded-md md:px-3',
              'transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97]',
              'focus-visible:shadow-focus focus-visible:outline-none',
              isOn
                ? 'border-focus bg-brand-soft text-fg'
                : 'border-line-strong bg-surface text-fg-secondary hover:bg-subtle',
            )}
          >
            {isOn ? <ShellIcon name="check" size={14} className="animate-pop text-link" /> : null}
            {t(`filters.${entry}`, { count: counts[entry] })}
          </button>
        );
      })}
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations('Sessions.history');
  const inputId = useId();
  return (
    <div className="relative w-full md:w-[280px] lg:w-[240px] lg:shrink-0">
      <label htmlFor={inputId} className="sr-only">
        {t('searchLabel')}
      </label>
      <ShellIcon
        name="search"
        size={16}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-icon-strong"
      />
      <input
        id={inputId}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('searchPlaceholder')}
        autoComplete="off"
        className={cn(
          'h-11 w-full rounded-md border border-line bg-surface pr-3 pl-9 text-body-sm text-fg outline-none placeholder:text-fg-tertiary md:h-9',
          'transition-[border-color,box-shadow] duration-150 ease-out focus:border-focus focus:shadow-focus',
        )}
      />
    </div>
  );
}

function Pagination({
  shown,
  total,
  page,
  pages,
  onChange,
}: {
  shown: number;
  total: number;
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  const t = useTranslations('Sessions.history');
  return (
    <nav
      aria-label={t('pagination')}
      className="flex animate-fade-in flex-wrap items-center justify-between gap-3"
    >
      <p aria-live="polite" className="text-body-sm text-fg-secondary">
        {t('showing', { shown, total })}
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="max-md:h-11 max-md:px-4"
        >
          {t('previous')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className="max-md:h-11 max-md:px-4"
        >
          {t('next')}
        </Button>
      </div>
    </nav>
  );
}

function HistoryMessage({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex animate-pop flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-10 text-center md:p-12"
    >
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-full bg-brand-soft text-icon-brand"
      >
        <ShellIcon name="search" size={28} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {title}
      </h2>
      <p className="max-w-[420px] text-body-md text-fg-secondary">{body}</p>
      {action}
    </section>
  );
}
